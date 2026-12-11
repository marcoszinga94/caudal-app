// @vitest-environment node
import { mConStr0, mConStr1, serializeData, type UTxO } from "@meshsdk/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeStream, NFT_POLICY_ID, SETTINGS_ADDRESS, SETTINGS_UTXO } from "../../test/fixtures";

const mocks = vi.hoisted(() => ({
  fetchAddressUTxOs: vi.fn(),
}));

// Provider falso: reemplaza Koios para no tocar la red.
vi.mock("@meshsdk/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@meshsdk/core")>();
  class FakeKoiosProvider {
    fetchAddressUTxOs = mocks.fetchAddressUTxOs;
  }
  return { ...actual, KoiosProvider: FakeKoiosProvider };
});

import { fetchPaused, fetchSettingsUtxo, fetchStreams, getProvider } from "./chain";

const settingsUtxo = (datum: string): UTxO => ({
  input: SETTINGS_UTXO.input,
  output: { ...SETTINGS_UTXO.output, plutusData: datum },
});

beforeEach(() => {
  mocks.fetchAddressUTxOs.mockReset();
});

describe("fetchStreams", () => {
  it("decodifica solo los UTxOs con datum de stream", async () => {
    const stream = makeStream();
    const withoutDatum: UTxO = {
      input: { txHash: "cd".repeat(32), outputIndex: 0 },
      output: {
        address: "addr_test1wscript",
        amount: [{ unit: "lovelace", quantity: "2000000" }],
      },
    };
    const broken: UTxO = {
      input: { txHash: "ef".repeat(32), outputIndex: 0 },
      output: {
        address: "addr_test1wscript",
        amount: [{ unit: "lovelace", quantity: "3000000" }],
        plutusData: "zz",
      },
    };
    mocks.fetchAddressUTxOs.mockResolvedValue([stream.utxo, withoutDatum, broken]);

    const streams = await fetchStreams("addr_test1wscript");
    expect(streams).toHaveLength(1);
    expect(streams[0]).toMatchObject({
      sender: stream.sender,
      recipient: stream.recipient,
      total: stream.total,
    });
  });

  it("ignora UTxOs con datum pero sin el NFT de recibo", async () => {
    const stream = makeStream();
    const spoofed: UTxO = {
      input: { txHash: "ab".repeat(32), outputIndex: 0 },
      output: {
        address: "addr_test1wscript",
        amount: [{ unit: "lovelace", quantity: "100000000" }],
        plutusData: stream.utxo.output.plutusData,
      },
    };
    mocks.fetchAddressUTxOs.mockResolvedValue([stream.utxo, spoofed]);

    const streams = await fetchStreams("addr_test1wscript", NFT_POLICY_ID);
    expect(streams).toHaveLength(1);
    expect(streams[0].utxo.input.txHash).toBe(stream.utxo.input.txHash);
  });
});

describe("fetchSettingsUtxo", () => {
  it("devuelve el UTxO que tiene datum", async () => {
    mocks.fetchAddressUTxOs.mockResolvedValue([settingsUtxo("d87980")]);
    const utxo = await fetchSettingsUtxo();
    expect(utxo?.input.txHash).toBe(SETTINGS_UTXO.input.txHash);
    expect(mocks.fetchAddressUTxOs).toHaveBeenCalledWith(
      SETTINGS_ADDRESS,
      expect.stringContaining("73657474696e6773"),
    );
  });

  it("devuelve undefined si no hay UTxOs", async () => {
    mocks.fetchAddressUTxOs.mockResolvedValue([]);
    await expect(fetchSettingsUtxo()).resolves.toBeUndefined();
  });
});

describe("fetchPaused", () => {
  it("lee el flag de pausa del datum", async () => {
    mocks.fetchAddressUTxOs.mockResolvedValue([
      settingsUtxo(serializeData(mConStr0([mConStr0([mConStr1([])])]))),
    ]);
    await expect(fetchPaused()).resolves.toBe(true);

    mocks.fetchAddressUTxOs.mockResolvedValue([
      settingsUtxo(serializeData(mConStr0([mConStr0([mConStr0([])])]))),
    ]);
    await expect(fetchPaused()).resolves.toBe(false);
  });

  it("devuelve null sin Settings o con un datum inválido", async () => {
    mocks.fetchAddressUTxOs.mockResolvedValue([]);
    await expect(fetchPaused()).resolves.toBeNull();

    mocks.fetchAddressUTxOs.mockResolvedValue([settingsUtxo("zz")]);
    await expect(fetchPaused()).resolves.toBeNull();
  });
});

it("reutiliza una sola instancia del provider", () => {
  expect(getProvider()).toBe(getProvider());
});
