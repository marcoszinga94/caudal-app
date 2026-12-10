// @vitest-environment node
import type { TransactionInfo, UTxO } from "@meshsdk/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  COMPANY_PKH,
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

const utxo = (seed: string, address: string, datum?: string, lovelace = 100_000_000): UTxO => ({
  input: { txHash: seed.repeat(32), outputIndex: 0 },
  output: {
    address,
    amount: [{ unit: "lovelace", quantity: String(lovelace) }],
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

const provider = {
  fetchAddressTxs: vi.fn(),
  fetchUTxOs: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getProvider.mockReturnValue(provider);
  provider.fetchAddressTxs.mockResolvedValue([tx("tx-create"), tx("tx-claim"), tx("tx-cancel")]);
  provider.fetchUTxOs.mockImplementation(async (hash: string) => {
    if (hash === "tx-create") {
      return [
        utxo("aa", SCRIPT_ADDRESS, scriptDatum(0), 100_000_000),
        utxo("bb", TREASURY_ADDRESS, undefined, 4_500_000),
      ];
    }
    if (hash === "tx-claim") {
      return [
        utxo("cc", SCRIPT_ADDRESS, scriptDatum(50_000_000), 50_000_000),
        utxo("dd", WORKER_ADDRESS, undefined, 50_000_000),
      ];
    }
    return [utxo("ee", WORKER_ADDRESS, undefined, 50_000_000)];
  });
});

describe("fetchProtocolActivity", () => {
  it("clasifica aperturas, cobros y cierres", async () => {
    const events = await fetchProtocolActivity(SCRIPT_ADDRESS, 10);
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
    });

    expect(events[2]).toMatchObject({
      txHash: "tx-cancel",
      action: "cancel",
      sender: "",
      recipient: "",
      remaining: 0,
    });
  });

  it("respeta el límite y no consulta más transacciones", async () => {
    const events = await fetchProtocolActivity(SCRIPT_ADDRESS, 2);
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

    const events = await fetchProtocolActivity(SCRIPT_ADDRESS, 10_000);
    expect(provider.fetchUTxOs).toHaveBeenCalledTimes(ACTIVITY_MAX);
    expect(events).toHaveLength(ACTIVITY_MAX);
  });

  it("salta una transacción ilegible y sigue con las demás", async () => {
    provider.fetchUTxOs.mockImplementation(async (hash: string) => {
      if (hash === "tx-create") throw new Error("koios caído");
      return [utxo("ee", WORKER_ADDRESS, undefined, 50_000_000)];
    });

    const events = await fetchProtocolActivity(SCRIPT_ADDRESS, 10);
    expect(events.map((event) => event.txHash)).toEqual(["tx-claim", "tx-cancel"]);
  });

  it("propaga el error de la consulta principal", async () => {
    provider.fetchAddressTxs.mockRejectedValue(new Error("Network Error"));
    await expect(fetchProtocolActivity(SCRIPT_ADDRESS, 10)).rejects.toThrow("Network Error");
  });
});

// La fecha se calcula con el slot de preprod.
it("ancla la fecha al slot", async () => {
  const events = await fetchProtocolActivity(SCRIPT_ADDRESS, 1);
  expect(new Date(events[0].time).getFullYear()).toBeGreaterThan(2020);
});
