import { mConStr0, serializeData, type UTxO } from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import {
  accruedAt,
  creationFeeLovelace,
  decodeStreamDatum,
  hasBundledBlueprint,
  MAX_CANCEL_VALIDITY_WINDOW_MS,
  streamReceipt,
  StreamContract,
  type ChainStream,
  type StreamScript,
} from "./stream.js";

// These tests are offline: script derivation and transaction parts are pure,
// so no provider, wallet or devnet is needed. The real chain round-trip lives
// in stream.integration.test.ts.

const SETTINGS_POLICY = "b1".repeat(28);
const SETTINGS_TOKEN = "73657474696e6773"; // "settings"
const SETTINGS_ADDRESS = "addr_test1wzcjau8caxyx7t5f2tp8kxlz6tkgfgj96la0z60ajwmh8nsd074lg";
const TREASURY =
  "addr_test1qrgyvm9kfkk0gv5esy42c89qdsqhjrvuv7vlxe6hjyfca28f5730ntrmweutnz5ztaa36z9p0fhgvfj3wy500glw2v5swe0gqf";
const SENDER = "33".repeat(28);
const RECIPIENT = "44".repeat(28);
const SEED_TX = "88".repeat(32);
const STREAM_TOTAL = 300_000_000;
const STREAM_START = 1_700_000_000_000;
const STREAM_END = STREAM_START + 86_400_000;

const settingsUtxo = {
  input: { txHash: "00".repeat(32), outputIndex: 9 },
  output: {
    address: SETTINGS_ADDRESS,
    amount: [{ unit: "lovelace", quantity: "2000000" }],
    plutusData: "d87980",
    scriptRef: undefined,
  },
} as unknown as Parameters<StreamContract["createStreamParts"]>[3];

function offlineContract(options: { validityWindowMs?: number } = {}): StreamContract {
  return new StreamContract({
    // Pure derivation does not touch these; cast for the offline test.
    provider: undefined as never,
    wallet: undefined as never,
    network: "preprod",
    settings: {
      policyId: SETTINGS_POLICY,
      tokenName: SETTINGS_TOKEN,
      address: SETTINGS_ADDRESS,
    },
    treasuryAddress: TREASURY,
    createFeeBps: 75,
    validityWindowMs: options.validityWindowMs,
  });
}

/** A decoded stream with its UTxO, enough for the pure Cancel parts. */
function makeChainStream(overrides: Partial<ChainStream> = {}): ChainStream {
  const script = offlineContract().getScripts();
  const total = overrides.total ?? STREAM_TOTAL;
  const start = overrides.start ?? STREAM_START;
  const end = overrides.end ?? STREAM_END;
  const receipt = streamReceipt({
    sender: SENDER,
    recipient: RECIPIENT,
    total,
    start,
    end,
    seedTx: SEED_TX,
    seedIndex: 1,
  });
  const unit = `${script.nftPolicyId}${receipt}`;
  const utxo = {
    input: { txHash: "99".repeat(32), outputIndex: 0 },
    output: {
      address: script.address,
      amount: [
        { unit: "lovelace", quantity: String(total) },
        { unit, quantity: "1" },
      ],
      plutusData: undefined,
      scriptRef: undefined,
    },
  } as unknown as UTxO;

  return {
    utxo,
    sender: SENDER,
    recipient: RECIPIENT,
    total,
    start,
    end,
    withdrawn: 0,
    seedTx: SEED_TX,
    seedIndex: 1,
    ...overrides,
  };
}

type ValidityPart = { kind: string; from: number; until: number };
type PayPart = { label?: string; output: { amount: { coin: bigint | string } } };

describe("Caudal stream off-chain", () => {
  it.runIf(hasBundledBlueprint())(
    "derives the receipt policy and the stream address from the blueprint",
    () => {
      const scripts = offlineContract().getScripts();

      // blake2b-224 hashes are 28 bytes → 56 hex chars.
      expect(scripts.nftPolicyId).toMatch(/^[0-9a-f]{56}$/);
      expect(scripts.hash).toMatch(/^[0-9a-f]{56}$/);
      expect(scripts.address.startsWith("addr_test")).toBe(true);
      expect(scripts.nftCode.length).toBeGreaterThan(0);
    },
  );

  it("matches the Aiken receipt vector", () => {
    expect(
      streamReceipt({
        sender: SENDER,
        recipient: RECIPIENT,
        total: 1_000,
        start: 1_000,
        end: 2_000,
        seedTx: SEED_TX,
        seedIndex: 1,
      }),
    ).toBe("79da5f19e483092695960facc6926fc4996d815a9ddd69469cb8ebecb69a70bd");
  });

  it("computes the accrued amount and the creation fee", () => {
    expect(accruedAt(1_000, 1_000, 2_000, 1_500)).toBe(500);
    expect(accruedAt(1_000, 1_000, 2_000, 500)).toBe(0);
    expect(accruedAt(1_000, 1_000, 2_000, 3_000)).toBe(1_000);

    // 0.75% of 300 ADA = 2.25 ADA, above the min-UTxO.
    expect(creationFeeLovelace(300_000_000, 75)).toBe(2_250_000);
    // 0.75% of 100 ADA = 0.75 ADA, below the min-UTxO: waived.
    expect(creationFeeLovelace(100_000_000, 75)).toBe(0);
  });

  it.runIf(hasBundledBlueprint())(
    "builds the create parts with the receipt, fee and Settings reference",
    () => {
      const contract = offlineContract();
      const parts = contract.createStreamParts(
        {
          senderPkh: SENDER,
          recipientPkh: RECIPIENT,
          totalLovelace: 300_000_000,
          durationMs: 86_400_000,
          seed: { txHash: SEED_TX, outputIndex: 1 },
        },
        contract.getScripts(),
        1_700_000_000_000,
        settingsUtxo,
      );
      const labels = parts.map((part) => (part as { label?: string }).label);

      expect(labels).toEqual(["seed", "stream", "stream-nft", "sender", "settings", "create-fee"]);
    },
  );

  it("decodes a stream datum", () => {
    const cbor = serializeData(
      mConStr0([
        SENDER,
        RECIPIENT,
        300_000_000,
        1_700_000_000_000,
        1_700_086_400_000,
        0,
        SEED_TX,
        1,
      ]),
      "Mesh",
    );
    const stream = decodeStreamDatum({} as never, cbor);

    expect(stream.sender).toBe(SENDER);
    expect(stream.recipient).toBe(RECIPIENT);
    expect(stream.total).toBe(300_000_000);
    expect(stream.seedTx).toBe(SEED_TX);
    expect(stream.seedIndex).toBe(1);
  });

  it.runIf(hasBundledBlueprint())("exposes a stable script object", () => {
    const contract = offlineContract();
    const a: StreamScript = contract.getScripts();
    const b: StreamScript = contract.getScripts();
    expect(b).toBe(a);
  });

  it.runIf(hasBundledBlueprint())(
    "settles Cancel at the upper bound, not at a forged lower bound",
    () => {
      const contract = offlineContract();
      const stream = makeChainStream();
      // A malicious sender could use lower = start (0 accrued) to pay 0. The
      // builder must settle at the window's upper bound instead.
      const parts = contract.cancelStreamParts(
        stream,
        contract.getScripts(),
        TREASURY,
        STREAM_START,
      );
      const validityPart = parts.find((part) => part.kind === "validity") as
        ValidityPart | undefined;
      expect(validityPart?.from).toBe(STREAM_START);
      expect(validityPart?.until).toBe(STREAM_START + 15 * 60_000);

      const expected = accruedAt(
        stream.total,
        stream.start,
        stream.end,
        STREAM_START + 15 * 60_000,
      );
      expect(expected).toBeGreaterThan(0);
      const pay = parts.find((part) => (part as unknown as PayPart).label === "pay") as
        PayPart | undefined;
      expect(BigInt(pay!.output.amount.coin)).toBe(BigInt(expected));
    },
  );

  it.runIf(hasBundledBlueprint())("rejects a Cancel window wider than the contract maximum", () => {
    const contract = offlineContract({
      validityWindowMs: MAX_CANCEL_VALIDITY_WINDOW_MS + 1,
    });
    const stream = makeChainStream();
    expect(() =>
      contract.cancelStreamParts(stream, contract.getScripts(), TREASURY, STREAM_START),
    ).toThrow(/validity window/i);
  });
});
