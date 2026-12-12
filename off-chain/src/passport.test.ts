import { MeshWallet, deserializeAddress } from "@meshsdk/core";
import { beforeAll, describe, expect, it } from "vitest";

import {
  canonicalize,
  parsePassportEnvelope,
  passportSummary,
  verifyPassportEnvelope,
  type OffchainPassportEnvelope,
  type OffchainPassportPayload,
} from "./passport.js";

const SCRIPT = "addr_test1wscript";
const POLICY = "policy";
const SNAPSHOT = Date.UTC(2026, 11, 11, 12, 0, 0);

let payload: OffchainPassportPayload;
let envelope: OffchainPassportEnvelope;

beforeAll(async () => {
  const brewed = MeshWallet.brew();
  const words = Array.isArray(brewed) ? brewed : String(brewed).split(/\s+/);
  const wallet = new MeshWallet({ networkId: 0, key: { type: "mnemonic", words } });
  await wallet.init();
  const address = await wallet.getChangeAddress();
  const pkh = deserializeAddress(address).pubKeyHash ?? "";

  payload = {
    type: "caudal.payroll.passport",
    version: 1,
    network: "preprod",
    worker: { pkh, address },
    protocol: { scriptAddress: SCRIPT, receiptPolicy: POLICY },
    snapshotAt: new Date(SNAPSHOT).toISOString(),
    metrics: {
      earnedLovelace: 300_000_000,
      settledLovelace: 100_000_000,
      claimableLovelace: 200_000_000,
      contractedLovelace: 600_000_000,
      streams: 1,
      activeStreams: 1,
      closedStreams: 0,
      employers: 1,
      firstPayroll: new Date(SNAPSHOT - 86_400_000).toISOString(),
      lastPayroll: new Date(SNAPSHOT).toISOString(),
      daysCovered: 1,
      averageMonthlyLovelace: 300_000_000,
    },
    sources: ["aa".repeat(32)],
  };
  const signature = await wallet.signData(canonicalize(payload), address);
  envelope = { payload, signature };
});

describe("off-chain passport verifier", () => {
  it("acepta la firma y el vínculo del deployment", async () => {
    const result = await verifyPassportEnvelope(envelope, {
      network: "preprod",
      scriptAddress: SCRIPT,
      receiptPolicy: POLICY,
    });
    expect(result.signature).toBe("valid");
    expect(result.binding).toEqual({
      network: true,
      script: true,
      policy: true,
      worker: true,
    });
    expect(result.errors).toEqual([]);
  });

  it("rechaza un payload alterado", async () => {
    const tampered: OffchainPassportEnvelope = {
      payload: { ...payload, metrics: { ...payload.metrics, earnedLovelace: 1 } },
      signature: envelope.signature,
    };
    const result = await verifyPassportEnvelope(tampered, { network: "preprod" });
    expect(result.signature).toBe("invalid");
    expect(result.errors).toContain("signature_invalid");
  });

  it("marca un script o una red distintos", async () => {
    const result = await verifyPassportEnvelope(envelope, {
      network: "mainnet",
      scriptAddress: "addr_test1other",
      receiptPolicy: "other",
    });
    expect(result.signature).toBe("valid");
    expect(result.binding.network).toBe(false);
    expect(result.binding.script).toBe(false);
    expect(result.binding.policy).toBe(false);
    expect(result.errors).toEqual(["network", "script", "policy"]);
  });

  it("parsea el JSON y resume las métricas", () => {
    const parsed = parsePassportEnvelope(JSON.stringify(envelope));
    expect(canonicalize(parsed.payload)).toBe(canonicalize(payload));
    const summary = passportSummary(parsed).join("\n");
    expect(summary).toContain("300.00 ADA");
    expect(summary).toContain("streams:  1");

    expect(() => parsePassportEnvelope("no-json")).toThrow(/valid JSON/);
    expect(() => parsePassportEnvelope(JSON.stringify({ payload }))).toThrow(/signature/);
  });
});
