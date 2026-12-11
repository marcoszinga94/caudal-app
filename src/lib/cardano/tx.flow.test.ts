// @vitest-environment node
import { DEFAULT_V3_COST_MODEL_LIST } from "@meshsdk/core";
import { deserializeTx, getTransactionInputs } from "@meshsdk/core-cst";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  COMPANY_PKH,
  FIXED_NOW,
  PROTOCOL,
  SCRIPT_ADDRESS,
  SETTINGS_UTXO,
  TREASURY_ADDRESS,
  WORKER_ADDRESS,
  makeStream,
} from "../../test/fixtures";
import { streamScript } from "./scripts";
import type { UTxO } from "@meshsdk/core";

const mocks = vi.hoisted(() => ({
  getProvider: vi.fn(),
  fetchSettingsUtxo: vi.fn(),
  clearProviderCache: vi.fn(),
}));

vi.mock("./chain", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./chain")>()),
  getProvider: mocks.getProvider,
  fetchSettingsUtxo: mocks.fetchSettingsUtxo,
  clearProviderCache: mocks.clearProviderCache,
}));

import { cancelStreamTx, claimStreamTx, createStreamTx } from "./tx";

const SCRIPT = streamScript({
  settingsPolicyId: "b12ef0f8e9886f2e8952c27b1be2d2ec84a245d7faf169fd93b773ce",
  settingsTokenName: "settings",
  feeBps: 0,
  createFeeBps: 75,
  treasuryPkh: "d0466cb64dacf43299812aac1ca06c01790d9c6799f3675791138ea8",
});

const utxo = (seed: string, lovelace: number, index = 0): UTxO => ({
  input: { txHash: seed.repeat(32), outputIndex: index },
  output: {
    address: WORKER_ADDRESS,
    amount: [{ unit: "lovelace", quantity: String(lovelace) }],
  },
});

let splitDone = false;

const provider = () => ({
  fetchProtocolParameters: async () => PROTOCOL,
  fetchLatestBlock: async () => ({
    hash: "0".repeat(64),
    block_no: 1,
    slot: 141_253_000,
    time: Math.floor(FIXED_NOW / 1000),
  }),
  fetchAddressUTxOs: async () => [],
  fetchUTxOs: async () => [],
  fetchCostModels: async () => [[], [], DEFAULT_V3_COST_MODEL_LIST],
  submitTx: async () => {
    splitDone = true;
    return "0".repeat(64);
  },
});

const addressOf = (out: unknown): string => {
  const address = (
    out as { address: () => { toBech32?: () => string; to_bech32?: () => string } }
  ).address();
  return address.toBech32?.() ?? address.to_bech32?.() ?? String(address);
};

const fundedWallet = () => ({
  changeAddress: WORKER_ADDRESS,
  utxos: [utxo("aa", 1_000_000_000), utxo("bb", 10_000_000, 1)],
  signTx: async (tx: string) => tx,
  submitTx: async () => "0".repeat(64),
});

beforeEach(() => {
  // Los fixtures están anclados a FIXED_NOW; sin esto los tests dependen del
  // reloj real y dejan de pasar cuando el stream de prueba vence.
  vi.spyOn(Date, "now").mockReturnValue(FIXED_NOW);
  splitDone = false;
  mocks.getProvider.mockReturnValue(provider());
  mocks.fetchSettingsUtxo.mockResolvedValue(SETTINGS_UTXO);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createStreamTx", () => {
  it("construye la creación con el monto y la comisión", async () => {
    const built = await createStreamTx(fundedWallet() as never, {
      senderPkh: COMPANY_PKH,
      recipientPkh: "03328a4bed726fe5a4152a4a8d639ad4420327dfaa1af13954b4fac7",
      totalLovelace: 600_000_000,
      days: 30,
    });

    const addresses = (deserializeTx(built.partialTx).body().outputs() as unknown[]).map(addressOf);
    expect(addresses).toContain(SCRIPT_ADDRESS);
    expect(addresses).toContain(TREASURY_ADDRESS);
  }, 30_000);
});

describe("claimStreamTx", () => {
  it("no consulta Settings para cobrar", async () => {
    const built = await claimStreamTx(fundedWallet() as never, makeStream(), WORKER_ADDRESS, {
      script: SCRIPT,
    });

    expect(mocks.fetchSettingsUtxo).not.toHaveBeenCalled();
    const body = deserializeTx(built.partialTx).body();
    const addresses = (body.outputs() as unknown[]).map(addressOf);
    expect(addresses).toContain(WORKER_ADDRESS);
    expect(addresses).toContain(SCRIPT_ADDRESS);
  }, 30_000);

  it("separa el colateral cuando la wallet tiene un solo UTxO", async () => {
    const wallet = {
      changeAddress: WORKER_ADDRESS,
      // El split deja dos UTxOs, uno de ellos con 5 ADA.
      get utxos() {
        return splitDone
          ? [utxo("aa", 15_000_000), utxo("bb", 5_000_000, 1)]
          : [utxo("aa", 20_000_000)];
      },
      signTx: async (tx: string) => {
        splitDone = true;
        return tx;
      },
      submitTx: async () => {
        splitDone = true;
        return "0".repeat(64);
      },
    };
    const progress = vi.fn();

    const built = await claimStreamTx(wallet as never, makeStream(), WORKER_ADDRESS, {
      script: SCRIPT,
      onProgress: progress,
    });

    expect(progress).toHaveBeenCalledWith("preparingClaim");
    expect(progress).toHaveBeenCalledWith("walletReady");
    expect(built.partialTx).toBeTruthy();
  }, 30_000);

  it("cierra y cobra todo cuando la stream ya terminó", async () => {
    const finished = makeStream({
      start: FIXED_NOW - 2 * 86_400_000,
      end: FIXED_NOW - 86_400_000,
    });
    const built = await claimStreamTx(fundedWallet() as never, finished, WORKER_ADDRESS, {
      script: SCRIPT,
    });

    const body = deserializeTx(built.partialTx).body();
    const addresses = (body.outputs() as unknown[]).map(addressOf);
    expect(addresses).not.toContain(SCRIPT_ADDRESS);
    expect(addresses).toContain(WORKER_ADDRESS);
  }, 30_000);

  it("ignora los UTxOs cacheados de la wallet y arma con los del provider", async () => {
    const staleHash = "aa".repeat(32);
    mocks.getProvider.mockReturnValue({
      ...provider(),
      fetchAddressUTxOs: async () => [utxo("bb", 15_000_000), utxo("cc", 5_000_000, 1)],
    });
    const wallet = {
      getChangeAddress: async () => WORKER_ADDRESS,
      getUtxos: async () => [utxo("aa", 20_000_000)],
      signTx: async (tx: string) => tx,
      submitTx: async () => "0".repeat(64),
    };

    const built = await claimStreamTx(wallet as never, makeStream(), WORKER_ADDRESS, {
      script: SCRIPT,
    });

    const refs = getTransactionInputs(built.partialTx).map(
      (input) => `${input.txHash}#${input.outputIndex}`,
    );
    expect(refs).not.toContain(`${staleHash}#0`);
    expect(refs.some((ref) => ref.startsWith("bb".repeat(32)))).toBe(true);
    // Un UTxO no puede ser input y colateral a la vez.
    expect(new Set(refs).size).toBe(refs.length);
  }, 30_000);

  it("pide fondos si la wallet no alcanza para el colateral", async () => {
    const wallet = {
      changeAddress: WORKER_ADDRESS,
      utxos: [utxo("aa", 5_000_000)],
      signTx: async (tx: string) => {
        splitDone = true;
        return tx;
      },
      submitTx: async () => {
        splitDone = true;
        return "0".repeat(64);
      },
    };

    await expect(
      claimStreamTx(wallet as never, makeStream(), WORKER_ADDRESS, {
        script: SCRIPT,
      }),
    ).rejects.toThrow("walletCollateralNeeded");
  });

  it("falla si el split no deja un UTxO de colateral", async () => {
    const wallet = {
      changeAddress: WORKER_ADDRESS,
      utxos: [utxo("aa", 20_000_000)],
      signTx: async (tx: string) => {
        splitDone = true;
        return tx;
      },
      submitTx: async () => {
        splitDone = true;
        return "0".repeat(64);
      },
    };

    await expect(
      claimStreamTx(wallet as never, makeStream(), WORKER_ADDRESS, {
        script: SCRIPT,
      }),
    ).rejects.toThrow("walletNotReady");
  }, 30_000);
});

describe("cancelStreamTx", () => {
  it("construye la cancelación sin dejar output en el script", async () => {
    const built = await cancelStreamTx(fundedWallet() as never, makeStream(), WORKER_ADDRESS, {
      script: SCRIPT,
      onProgress: vi.fn(),
    });

    const body = deserializeTx(built.partialTx).body();
    const addresses = (body.outputs() as unknown[]).map(addressOf);
    expect(addresses).not.toContain(SCRIPT_ADDRESS);
  }, 30_000);
});
