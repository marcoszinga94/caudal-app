import { checkSignature, deserializeAddress } from "@meshsdk/core";

import { canonicalize } from "./canonical";
import { payrollMetrics } from "./metrics";
import {
  PASSPORT_TYPE,
  PASSPORT_VERSION,
  type PassportChainCheck,
  type PassportEnvelope,
  type PassportExpected,
  type PassportMetricKey,
  type PassportMetrics,
  type PassportPayload,
  type PassportStreamRecord,
  type PassportVerification,
  type PassportVerifyError,
  type PayrollStream,
} from "./types";

// Verificación del pasaporte. Tres capas independientes:
//   1. estructura y vínculo con el deployment (red, script, policy, worker);
//   2. firma CIP-30 / CIP-8 de la wallet;
//   3. recomputación de las métricas desde la cadena (en `chain.ts`/UI).

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === "string";
const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isNetwork = (value: unknown): value is "preprod" | "mainnet" =>
  value === "preprod" || value === "mainnet";
const isStatus = (value: unknown): value is "active" | "closed" =>
  value === "active" || value === "closed";

const parseMetrics = (value: unknown): PassportMetrics => {
  if (!isRecord(value)) throw new Error("passport.metrics must be an object");
  const keys = [
    "earnedLovelace",
    "settledLovelace",
    "claimableLovelace",
    "contractedLovelace",
    "streams",
    "activeStreams",
    "closedStreams",
    "employers",
    "daysCovered",
    "averageMonthlyLovelace",
  ] as const;
  for (const key of keys) {
    if (!isNumber(value[key])) throw new Error(`passport.metrics.${key} must be a number`);
  }
  const firstPayroll = value.firstPayroll;
  const lastPayroll = value.lastPayroll;
  if (firstPayroll !== null && !isString(firstPayroll)) {
    throw new Error("passport.metrics.firstPayroll must be a string or null");
  }
  if (lastPayroll !== null && !isString(lastPayroll)) {
    throw new Error("passport.metrics.lastPayroll must be a string or null");
  }
  return {
    earnedLovelace: value.earnedLovelace as number,
    settledLovelace: value.settledLovelace as number,
    claimableLovelace: value.claimableLovelace as number,
    contractedLovelace: value.contractedLovelace as number,
    streams: value.streams as number,
    activeStreams: value.activeStreams as number,
    closedStreams: value.closedStreams as number,
    employers: value.employers as number,
    firstPayroll: firstPayroll as string | null,
    lastPayroll: lastPayroll as string | null,
    daysCovered: value.daysCovered as number,
    averageMonthlyLovelace: value.averageMonthlyLovelace as number,
  };
};

const parseStreamRecord = (value: unknown): PassportStreamRecord => {
  if (!isRecord(value)) throw new Error("passport.streams[] must be an object");
  for (const key of ["receipt", "seedTx", "sender", "start", "end"] as const) {
    if (!isString(value[key])) throw new Error(`passport.streams[].${key} must be a string`);
  }
  for (const key of ["seedIndex", "total", "earnedLovelace", "withdrawnLovelace"] as const) {
    if (!isNumber(value[key])) throw new Error(`passport.streams[].${key} must be a number`);
  }
  if (!isStatus(value.status)) throw new Error("passport.streams[].status must be active|closed");
  if (value.closedAt !== null && !isString(value.closedAt)) {
    throw new Error("passport.streams[].closedAt must be a string or null");
  }
  return {
    receipt: value.receipt as string,
    seedTx: value.seedTx as string,
    seedIndex: value.seedIndex as number,
    sender: value.sender as string,
    total: value.total as number,
    start: value.start as string,
    end: value.end as string,
    status: value.status,
    closedAt: value.closedAt as string | null,
    earnedLovelace: value.earnedLovelace as number,
    withdrawnLovelace: value.withdrawnLovelace as number,
  };
};

const parsePayload = (value: unknown): PassportPayload => {
  if (!isRecord(value)) throw new Error("passport.payload must be an object");
  if (value.type !== PASSPORT_TYPE) throw new Error("Unsupported passport type");
  if (value.version !== PASSPORT_VERSION) throw new Error("Unsupported passport version");
  if (!isNetwork(value.network)) throw new Error("passport.network must be preprod|mainnet");

  const worker = value.worker;
  if (!isRecord(worker) || !isString(worker.pkh) || !isString(worker.address)) {
    throw new Error("passport.worker must contain pkh and address");
  }
  const protocol = value.protocol;
  if (
    !isRecord(protocol) ||
    !isString(protocol.scriptAddress) ||
    !isString(protocol.receiptPolicy)
  ) {
    throw new Error("passport.protocol must contain scriptAddress and receiptPolicy");
  }
  if (!isString(value.snapshotAt) || Number.isNaN(Date.parse(value.snapshotAt))) {
    throw new Error("passport.snapshotAt must be an ISO date");
  }
  if (!Array.isArray(value.sources) || !value.sources.every(isString)) {
    throw new Error("passport.sources must be a string array");
  }

  const payload: PassportPayload = {
    type: PASSPORT_TYPE,
    version: PASSPORT_VERSION,
    network: value.network,
    worker: { pkh: worker.pkh, address: worker.address },
    protocol: {
      scriptAddress: protocol.scriptAddress,
      receiptPolicy: protocol.receiptPolicy,
    },
    snapshotAt: value.snapshotAt,
    metrics: parseMetrics(value.metrics),
    sources: value.sources,
  };

  if (value.streams !== undefined) {
    if (!Array.isArray(value.streams)) throw new Error("passport.streams must be an array");
    payload.streams = value.streams.map(parseStreamRecord);
  }
  if (value.senders !== undefined) {
    if (!Array.isArray(value.senders) || !value.senders.every(isString)) {
      throw new Error("passport.senders must be a string array");
    }
    payload.senders = value.senders;
  }

  return payload;
};

/** Parsea y valida la forma del envelope. Lanza un Error con un mensaje claro. */
export function parsePassportEnvelope(text: string): PassportEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("The passport is not valid JSON");
  }
  if (!isRecord(parsed)) throw new Error("The passport must be a JSON object");
  const signature = parsed.signature;
  if (
    !isRecord(signature) ||
    !isString(signature.signature) ||
    !isString(signature.key) ||
    signature.signature.length === 0 ||
    signature.key.length === 0
  ) {
    throw new Error("The passport has no CIP-30 signature");
  }
  return {
    payload: parsePayload(parsed.payload),
    signature: { signature: signature.signature, key: signature.key },
  };
}

const pkhOf = (address: string): string => {
  try {
    return deserializeAddress(address).pubKeyHash ?? "";
  } catch {
    return "";
  }
};

/**
 * Comprueba el vínculo con el deployment y la firma. No consulta la cadena:
 * eso lo hace `comparePassportToStreams` con `fetchPayrollStreams`.
 */
export async function verifyPassportEnvelope(
  envelope: PassportEnvelope,
  expected: PassportExpected,
): Promise<PassportVerification> {
  const { payload, signature } = envelope;
  const errors: PassportVerifyError[] = [];

  const binding = {
    network: payload.network === expected.network,
    script: payload.protocol.scriptAddress === expected.scriptAddress,
    policy: payload.protocol.receiptPolicy === expected.receiptPolicy,
    worker: pkhOf(payload.worker.address) === payload.worker.pkh && payload.worker.pkh.length > 0,
  };
  if (!binding.network) errors.push("network");
  if (!binding.script) errors.push("script");
  if (!binding.policy) errors.push("policy");
  if (!binding.worker) errors.push("worker_address");

  let status: PassportVerification["signature"] = "invalid";
  try {
    const valid = await checkSignature(
      canonicalize(payload),
      { signature: signature.signature, key: signature.key },
      payload.worker.address,
    );
    status = valid ? "valid" : "invalid";
    if (!valid) errors.push("signature_invalid");
  } catch {
    status = "error";
    errors.push("signature_error");
  }

  return { signature: status, binding, errors };
}

const METRIC_KEYS: PassportMetricKey[] = [
  "earnedLovelace",
  "settledLovelace",
  "claimableLovelace",
  "contractedLovelace",
  "streams",
  "activeStreams",
  "closedStreams",
  "employers",
  "firstPayroll",
  "lastPayroll",
  "daysCovered",
  "averageMonthlyLovelace",
];

/**
 * Compara las métricas firmadas con las recomputadas desde la cadena. Las
 * métricas "líquidas" (`settled`, `claimable`) y los conteos de streams pueden
 * cambiar si la cadena avanzó; el verificador las muestra igual para que el
 * usuario vea la diferencia.
 */
export function comparePassportToStreams(
  payload: PassportPayload,
  streams: readonly PayrollStream[],
): PassportChainCheck {
  const recomputed = payrollMetrics(streams, Date.parse(payload.snapshotAt));
  const mismatches = METRIC_KEYS.filter((key) => payload.metrics[key] !== recomputed[key]);
  return {
    status: mismatches.length === 0 ? "match" : "mismatch",
    recomputed,
    mismatches,
  };
}
