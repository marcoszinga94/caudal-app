// @vitest-environment node
import { MeshWallet, deserializeAddress } from "@meshsdk/core";
import { beforeAll, describe, expect, it } from "vitest";

import { canonicalize } from "./canonical";
import { buildPassportPayload } from "./metrics";
import { signPassport } from "./sign";
import { comparePassportToStreams, parsePassportEnvelope, verifyPassportEnvelope } from "./verify";
import type { PassportEnvelope, PassportPayload, PayrollStream } from "./types";

const SCRIPT = "addr_test1wscript";
const POLICY = "policy";
const SNAPSHOT = Date.UTC(2026, 11, 11, 12, 0, 0);

let wallet: MeshWallet;
let address: string;
let payload: PassportPayload;
let envelope: PassportEnvelope;

beforeAll(async () => {
  const brewed = MeshWallet.brew();
  const words = Array.isArray(brewed) ? brewed : String(brewed).split(/\s+/);
  wallet = new MeshWallet({ networkId: 0, key: { type: "mnemonic", words } });
  await wallet.init();
  address = await wallet.getChangeAddress();
  const pkh = deserializeAddress(address).pubKeyHash ?? "";

  payload = buildPassportPayload({
    workerPkh: pkh,
    workerAddress: address,
    network: "preprod",
    scriptAddress: SCRIPT,
    receiptPolicy: POLICY,
    snapshotAt: SNAPSHOT,
    streams: [],
    sources: ["tx-a"],
  });
  envelope = await signPassport(wallet, address, payload);
});

const expected = {
  network: "preprod" as const,
  scriptAddress: SCRIPT,
  receiptPolicy: POLICY,
};

describe("verifyPassportEnvelope", () => {
  it("acepta una firma CIP-30 sobre el payload canónico", async () => {
    const result = await verifyPassportEnvelope(envelope, expected);
    expect(result.signature).toBe("valid");
    expect(result.binding).toEqual({
      network: true,
      script: true,
      policy: true,
      worker: true,
    });
    expect(result.errors).toEqual([]);
  });

  it("usa el adaptador CIP-30 cuando la wallet no es MeshWallet", async () => {
    const cip30 = {
      signData: (target: string, data: string) => wallet.signData(data, target),
    };
    const signed = await signPassport(cip30 as never, address, payload);
    const result = await verifyPassportEnvelope(signed, expected);
    expect(result.signature).toBe("valid");
    expect(signed.signature.signature).toBe(envelope.signature.signature);
  });

  it("rechaza un payload alterado después de firmar", async () => {
    const tampered: PassportEnvelope = {
      payload: {
        ...payload,
        metrics: { ...payload.metrics, earnedLovelace: payload.metrics.earnedLovelace + 1 },
      },
      signature: envelope.signature,
    };
    const result = await verifyPassportEnvelope(tampered, expected);
    expect(result.signature).toBe("invalid");
    expect(result.errors).toContain("signature_invalid");
  });

  it("marca el vínculo cuando la red o el script no coinciden", async () => {
    const result = await verifyPassportEnvelope(envelope, {
      ...expected,
      network: "mainnet",
      scriptAddress: "addr_test1other",
      receiptPolicy: "other-policy",
    });
    expect(result.signature).toBe("valid");
    expect(result.binding.network).toBe(false);
    expect(result.binding.script).toBe(false);
    expect(result.binding.policy).toBe(false);
    expect(result.errors).toEqual(["network", "script", "policy"]);
  });

  it("parsea un envelope desde JSON y rechaza entradas inválidas", async () => {
    const parsed = parsePassportEnvelope(JSON.stringify(envelope));
    expect(canonicalize(parsed.payload)).toBe(canonicalize(payload));

    expect(() => parsePassportEnvelope("no-json")).toThrow(/valid JSON/);
    expect(() => parsePassportEnvelope(JSON.stringify({ payload: {} }))).toThrow(/signature/);
    expect(() =>
      parsePassportEnvelope(JSON.stringify({ ...envelope, payload: { ...payload, version: 2 } })),
    ).toThrow(/version/);
  });
});

describe("comparePassportToStreams", () => {
  it("coincide con la misma foto de la cadena", () => {
    const result = comparePassportToStreams(payload, []);
    expect(result.status).toBe("match");
    expect(result.mismatches).toEqual([]);
  });

  it("detecta métricas que no se corresponden con la cadena", () => {
    const stream: PayrollStream = {
      key: "seed#0",
      receipt: "receipt",
      seedTx: "seed",
      seedIndex: 0,
      sender: "company",
      recipient: "worker",
      total: 600_000_000,
      start: SNAPSHOT - 86_400_000,
      end: SNAPSHOT + 29 * 86_400_000,
      withdrawn: 0,
      status: "active",
      closedAt: null,
      earned: 20_000_000,
    };
    const result = comparePassportToStreams(payload, [stream]);
    expect(result.status).toBe("mismatch");
    expect(result.mismatches).toContain("earnedLovelace");
    expect(result.recomputed?.earnedLovelace).toBe(20_000_000);
  });
});
