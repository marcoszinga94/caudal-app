import { checkSignature, deserializeAddress } from "@meshsdk/core";

// Verificador de Pasaportes de ingresos para el paquete off-chain.
//
// La canonicalización se repite acá a propósito: el paquete `caudal-off-chain`
// se publica/compila por separado del frontend Astro y no debe importar su
// código. El algoritmo es el mismo: claves ordenadas, sin espacios y números
// finitos.

export type PassportNetwork = "preprod" | "mainnet";

export type OffchainPassportPayload = {
  type: string;
  version: number;
  network: PassportNetwork;
  worker: { pkh: string; address: string };
  protocol: { scriptAddress: string; receiptPolicy: string };
  snapshotAt: string;
  metrics: Record<string, number | string | null>;
  streams?: unknown[];
  senders?: string[];
  sources: string[];
};

export type OffchainPassportEnvelope = {
  payload: OffchainPassportPayload;
  signature: { signature: string; key: string };
};

export type PassportExpected = {
  network?: PassportNetwork;
  scriptAddress?: string;
  receiptPolicy?: string;
};

export type PassportVerifyResult = {
  signature: "valid" | "invalid" | "error";
  binding: {
    network: boolean;
    script: boolean;
    policy: boolean;
    worker: boolean;
  };
  errors: string[];
};

const sortValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value !== null && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((sorted, key) => {
        const item = (value as Record<string, unknown>)[key];
        if (item !== undefined) sorted[key] = sortValue(item);
        return sorted;
      }, {});
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new Error(`Non-finite number in passport payload: ${value}`);
  }
  return value;
};

/** JSON canónico: el mismo string que firma la app. */
export const canonicalize = (value: unknown): string => JSON.stringify(sortValue(value));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === "string";

const isNetwork = (value: unknown): value is PassportNetwork =>
  value === "preprod" || value === "mainnet";

/** Parsea y valida la forma mínima del envelope. */
export function parsePassportEnvelope(text: string): OffchainPassportEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("The passport is not valid JSON");
  }
  if (!isRecord(parsed)) throw new Error("The passport must be a JSON object");
  const payload = parsed.payload;
  if (!isRecord(payload)) throw new Error("passport.payload must be an object");
  if (!isString(payload.type) || payload.type !== "caudal.payroll.passport") {
    throw new Error("Unsupported passport type");
  }
  if (payload.version !== 1) throw new Error("Unsupported passport version");
  if (!isNetwork(payload.network)) throw new Error("passport.network must be preprod|mainnet");
  const worker = payload.worker;
  if (!isRecord(worker) || !isString(worker.pkh) || !isString(worker.address)) {
    throw new Error("passport.worker must contain pkh and address");
  }
  const protocol = payload.protocol;
  if (
    !isRecord(protocol) ||
    !isString(protocol.scriptAddress) ||
    !isString(protocol.receiptPolicy)
  ) {
    throw new Error("passport.protocol must contain scriptAddress and receiptPolicy");
  }
  if (!isString(payload.snapshotAt) || Number.isNaN(Date.parse(payload.snapshotAt))) {
    throw new Error("passport.snapshotAt must be an ISO date");
  }
  if (!isRecord(payload.metrics)) throw new Error("passport.metrics must be an object");
  if (!Array.isArray(payload.sources) || !payload.sources.every(isString)) {
    throw new Error("passport.sources must be a string array");
  }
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
    payload: {
      type: payload.type,
      version: 1,
      network: payload.network,
      worker: { pkh: worker.pkh, address: worker.address },
      protocol: {
        scriptAddress: protocol.scriptAddress,
        receiptPolicy: protocol.receiptPolicy,
      },
      snapshotAt: payload.snapshotAt,
      metrics: payload.metrics as Record<string, number | string | null>,
      ...(Array.isArray(payload.streams) ? { streams: payload.streams } : {}),
      ...(Array.isArray(payload.senders) && payload.senders.every(isString)
        ? { senders: payload.senders }
        : {}),
      sources: payload.sources,
    },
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
 * Verifica la firma CIP-30 y, si se pasan datos del deployment, el vínculo.
 * No consulta la cadena: la recomputación es responsabilidad del verificador
 * que tenga un provider (la app o un backend).
 */
export async function verifyPassportEnvelope(
  envelope: OffchainPassportEnvelope,
  expected: PassportExpected = {},
): Promise<PassportVerifyResult> {
  const { payload, signature } = envelope;
  const errors: string[] = [];

  const binding = {
    network: expected.network === undefined || payload.network === expected.network,
    script:
      expected.scriptAddress === undefined ||
      payload.protocol.scriptAddress === expected.scriptAddress,
    policy:
      expected.receiptPolicy === undefined ||
      payload.protocol.receiptPolicy === expected.receiptPolicy,
    worker: pkhOf(payload.worker.address) === payload.worker.pkh && payload.worker.pkh.length > 0,
  };
  if (!binding.network) errors.push("network");
  if (!binding.script) errors.push("script");
  if (!binding.policy) errors.push("policy");
  if (!binding.worker) errors.push("worker_address");

  let status: PassportVerifyResult["signature"] = "invalid";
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

/** Resumen legible para el CLI. */
export function passportSummary(envelope: OffchainPassportEnvelope): string[] {
  const { payload } = envelope;
  const metrics = payload.metrics;
  const lovelace = (key: string): string => {
    const value = Number(metrics[key] ?? 0);
    return `${(value / 1_000_000).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ADA`;
  };
  return [
    `worker:   ${payload.worker.address}`,
    `network:  ${payload.network}`,
    `snapshot: ${payload.snapshotAt}`,
    `earned:   ${lovelace("earnedLovelace")}`,
    `settled:  ${lovelace("settledLovelace")}`,
    `claimable:${lovelace("claimableLovelace")}`,
    `streams:  ${String(metrics.streams ?? 0)}`,
    `sources:  ${payload.sources.length}`,
  ];
}
