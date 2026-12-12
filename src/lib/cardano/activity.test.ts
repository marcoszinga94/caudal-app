// @vitest-environment node
import type { TransactionInfo, UTxO } from "@meshsdk/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  COMPANY_PKH,
  NFT_POLICY_ID,
  SCRIPT_ADDRESS,
  TREASURY_ADDRESS,
  WORKER_ADDRESS,
  WORKER_PKH,
  makeStream,
} from "../../test/fixtures";

const mocks = vi.hoisted(() => ({
  getProvider: vi.fn(),
}));

vi.mock("./chain", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./chain")>()),
  getProvider: mocks.getProvider,
}));

import { ACTIVITY_MAX, fetchProtocolActivity } from "./activity";
import { streamReceipt } from "./receipt";

const utxo = (
  seed: string,
  address: string,
  datum?: string,
  lovelace = 100_000_000,
  assets: Array<{ unit: string; quantity: string }> = [],
): UTxO => ({
  input: { txHash: seed.repeat(32), outputIndex: 0 },
  output: {
    address,
    amount: [{ unit: "lovelace", quantity: String(lovelace) }, ...assets],
    ...(datum ? { plutusData: datum } : {}),
  },
});

const tx = (hash: string): TransactionInfo =>
  ({
    hash,
    block: "0".repeat(64),
    slot: "141253000",
    index: 0,
    deposit: "0",
    fees: "200000",
    size: 300,
    invalidBefore: "",
    invalidAfter: "",
    inputs: [],
    outputs: [],
  }) as TransactionInfo;

const scriptDatum = (withdrawn = 0): string =>
  makeStream({ withdrawn }).utxo.output.plutusData ?? "";

const streamUtxo = (seed: string, withdrawn: number, lovelace: number): UTxO => {
  const stream = makeStream({ withdrawn });
  const assets = stream.utxo.output.amount.filter((asset) => asset.unit !== "lovelace");
  return utxo(seed, SCRIPT_ADDRESS, scriptDatum(withdrawn), lovelace, assets);
};

const provider = {
  fetchAddressTxs: vi.fn(),
  fetchUTxOs: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => [] })),
  );
  mocks.getProvider.mockReturnValue(provider);
  provider.fetchAddressTxs.mockResolvedValue([tx("tx-create"), tx("tx-claim"), tx("tx-cancel")]);
  provider.fetchUTxOs.mockImplementation(async (hash: string) => {
    if (hash === "tx-create") {
      return [streamUtxo("aa", 0, 100_000_000), utxo("bb", TREASURY_ADDRESS, undefined, 4_500_000)];
    }
    if (hash === "tx-claim") {
      return [
        streamUtxo("cc", 50_000_000, 50_000_000),
        utxo("dd", WORKER_ADDRESS, undefined, 50_000_000),
      ];
    }
    return [utxo("ee", WORKER_ADDRESS, undefined, 50_000_000)];
  });
});

describe("fetchProtocolActivity", () => {
  it("clasifica aperturas, cobros y cierres", async () => {
    const events = await fetchProtocolActivity(SCRIPT_ADDRESS, NFT_POLICY_ID, 10);
    expect(events).toHaveLength(3);

    expect(events[0]).toMatchObject({
      txHash: "tx-create",
      action: "create",
      sender: COMPANY_PKH,
      recipient: WORKER_PKH,
      total: 100_000_000,
      withdrawn: 0,
      remaining: 100_000_000,
      fee: 4_500_000,
      seedTx: "cd".repeat(32),
      seedIndex: 0,
    });
    expect(events[0].time).toBeGreaterThan(0);

    expect(events[1]).toMatchObject({
      txHash: "tx-claim",
      action: "claim",
      sender: COMPANY_PKH,
      recipient: WORKER_PKH,
      withdrawn: 50_000_000,
      remaining: 50_000_000,
      fee: 0,
      seedTx: "cd".repeat(32),
      seedIndex: 0,
    });

    expect(events[2]).toMatchObject({
      txHash: "tx-cancel",
      action: "cancel",
      sender: "",
      recipient: "",
      remaining: 0,
    });
  });

  it("completa un cierre con la entrada gastada", async () => {
    provider.fetchAddressTxs.mockResolvedValue([tx("tx-cancel")]);
    provider.fetchUTxOs.mockResolvedValue([utxo("ee", WORKER_ADDRESS, undefined, 50_000_000)]);
    const datum = scriptDatum(50_000_000);
    const receipt = streamReceipt(makeStream({ withdrawn: 50_000_000 }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => [
          {
            tx_hash: "tx-cancel",
            inputs: [
              {
                payment_addr: { bech32: SCRIPT_ADDRESS },
                value: "100000000",
                asset_list: [{ policy_id: NFT_POLICY_ID, asset_name: receipt, quantity: "1" }],
                inline_datum: { bytes: datum },
              },
            ],
          },
        ],
      })),
    );

    const events = await fetchProtocolActivity(SCRIPT_ADDRESS, NFT_POLICY_ID, 10);
    expect(events[0]).toMatchObject({
      txHash: "tx-cancel",
      action: "cancel",
      sender: COMPANY_PKH,
      recipient: WORKER_PKH,
      total: 100_000_000,
      withdrawn: 50_000_000,
      remaining: 0,
      seedTx: "cd".repeat(32),
      seedIndex: 0,
    });
  });

  it("ignora un output con datum pero sin el NFT de recibo", async () => {
    provider.fetchAddressTxs.mockResolvedValue([tx("tx-create")]);
    provider.fetchUTxOs.mockResolvedValue([
      utxo("aa", SCRIPT_ADDRESS, scriptDatum(0), 100_000_000),
    ]);

    const events = await fetchProtocolActivity(SCRIPT_ADDRESS, NFT_POLICY_ID, 10);
    expect(events).toEqual([]);
  });

  it("respeta el límite y no consulta más transacciones", async () => {
    const events = await fetchProtocolActivity(SCRIPT_ADDRESS, NFT_POLICY_ID, 2);
    expect(events).toHaveLength(2);
    expect(provider.fetchUTxOs).toHaveBeenCalledTimes(2);
    expect(provider.fetchAddressTxs).toHaveBeenCalledWith(SCRIPT_ADDRESS, {
      order: "desc",
      maxPage: 1,
    });
  });

  it("no supera el máximo de eventos", async () => {
    const many = Array.from({ length: ACTIVITY_MAX + 10 }, (_, index) => tx(`tx-${index}`));
    provider.fetchAddressTxs.mockResolvedValue(many);
    provider.fetchUTxOs.mockResolvedValue([]);

    const events = await fetchProtocolActivity(SCRIPT_ADDRESS, NFT_POLICY_ID, 10_000);
    expect(provider.fetchUTxOs).toHaveBeenCalledTimes(ACTIVITY_MAX);
    expect(events).toHaveLength(ACTIVITY_MAX);
  });

  it("salta una transacción ilegible y sigue con las demás", async () => {
    provider.fetchUTxOs.mockImplementation(async (hash: string) => {
      if (hash === "tx-create") throw new Error("koios caído");
      return [utxo("ee", WORKER_ADDRESS, undefined, 50_000_000)];
    });

    const events = await fetchProtocolActivity(SCRIPT_ADDRESS, NFT_POLICY_ID, 10);
    expect(events.map((event) => event.txHash)).toEqual(["tx-claim", "tx-cancel"]);
  });

  it("propaga el error de la consulta principal", async () => {
    provider.fetchAddressTxs.mockRejectedValue(new Error("Network Error"));
    await expect(fetchProtocolActivity(SCRIPT_ADDRESS, NFT_POLICY_ID, 10)).rejects.toThrow(
      "Network Error",
    );
  });
});

// La fecha se calcula con el slot de preprod.
it("ancla la fecha al slot", async () => {
  const events = await fetchProtocolActivity(SCRIPT_ADDRESS, NFT_POLICY_ID, 1);
  expect(new Date(events[0].time).getFullYear()).toBeGreaterThan(2020);
});
