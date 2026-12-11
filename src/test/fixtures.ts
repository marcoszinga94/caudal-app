import { castProtocol, mConStr0, resolveDataHash, serializeData, type UTxO } from "@meshsdk/core";

import type { ChainStream } from "../lib/cardano/chain";
import type { ViewStream } from "../lib/app/model";

// Fixtures deterministas de preprod. No hay red: los tests usan estos datos.

export const DAY_MS = 86_400_000;
export const FIXED_NOW = 1_796_938_815_000;
export const STREAM_START = FIXED_NOW - DAY_MS / 2;
export const STREAM_END = FIXED_NOW + DAY_MS / 2;

export const COMPANY_PKH = "e10a23591a95bee3ea700239e23d9e8a1280ed46da9b81b78ed1f045";
export const WORKER_PKH = "03328a4bed726fe5a4152a4a8d639ad4420327dfaa1af13954b4fac7";
export const WORKER_ADDRESS =
  "addr_test1qqpn9zjta4exledyz54y4rtrnt2yyqe8m74p4ufe2j6043mjh3tz4ce7rtlw5chykgt4h6qpw4llmvk44nsxq6uq87uq5ysw33";
export const COMPANY_ADDRESS =
  "addr_test1qrss5g6er22macl2wqprnc3an69p9q8dgmdfhqdh3mglq3ggkrmsdcehk5py79tm48hm3ggjw97nj76y9yerr6lyf0nsmvzwq5";
export const TREASURY_ADDRESS =
  "addr_test1qrgyvm9kfkk0gv5esy42c89qdsqhjrvuv7vlxe6hjyfca28f5730ntrmweutnz5ztaa36z9p0fhgvfj3wy500glw2v5swe0gqf";
export const TREASURY_PKH = "d0466cb64dacf43299812aac1ca06c01790d9c6799f3675791138ea8";
export const SCRIPT_ADDRESS = "addr_test1wzz52v7m6fnyu6xxu39rv2408aegsfruyj590u7qq2nan7sl69vhx";
export const NFT_POLICY_ID = "3e9417c5a218e2fde20a358093a7d603fda88f70708d5a337403bce2";
export const SCRIPT_HASH = "854533dbd2664e68c6e44a362aaf3f7288247c24a857f3c002a7d9fa";
export const SETTINGS_ADDRESS = "addr_test1wzcjau8caxyx7t5f2tp8kxlz6tkgfgj96la0z60ajwmh8nsd074lg";
export const SETTINGS_POLICY_ID = "b12ef0f8e9886f2e8952c27b1be2d2ec84a245d7faf169fd93b773ce";
export const SETTINGS_UNIT = `${SETTINGS_POLICY_ID}73657474696e6773`;

export const PROTOCOL = castProtocol({
  epoch: 330,
  minFeeA: 44,
  minFeeB: 155381,
  maxBlockSize: 90112,
  maxTxSize: 16384,
  maxBlockHeaderSize: 1100,
  keyDeposit: 2000000,
  poolDeposit: 500000000,
  decentralisation: 0,
  minPoolCost: "170000000",
  priceMem: 0.0577,
  priceStep: 0.0000721,
  maxTxExMem: "17500000",
  maxTxExSteps: "10000000000",
  maxBlockExMem: "62000000",
  maxBlockExSteps: "20000000000",
  maxValSize: 5000,
  collateralPercent: 150,
  maxCollateralInputs: 3,
  coinsPerUtxoSize: 4310,
  minFeeRefScriptCostPerByte: 15,
});

export type StreamFixtureOptions = {
  id?: string;
  total?: number;
  start?: number;
  end?: number;
  withdrawn?: number;
  seedTx?: string;
  seedIndex?: number;
};

export const SEED_TX = "cd".repeat(32);
export const SEED_INDEX = 0;

export const streamDatum = (options: Required<StreamFixtureOptions>): string =>
  serializeData(
    mConStr0([
      COMPANY_PKH,
      WORKER_PKH,
      options.total,
      options.start,
      options.end,
      options.withdrawn,
      options.seedTx,
      options.seedIndex,
    ]),
  );

export function makeStream(options: StreamFixtureOptions = {}): ChainStream & { utxo: UTxO } {
  const resolved = {
    id: options.id ?? "6ba046d57a40ff0ed984bc522292dcfc70ff2322e42e3ee795c9f11f4487c6e7",
    total: options.total ?? 100_000_000,
    start: options.start ?? STREAM_START,
    end: options.end ?? STREAM_END,
    withdrawn: options.withdrawn ?? 0,
    seedTx: options.seedTx ?? SEED_TX,
    seedIndex: options.seedIndex ?? SEED_INDEX,
  };
  const receipt = resolveDataHash(
    mConStr0([
      COMPANY_PKH,
      WORKER_PKH,
      resolved.total,
      resolved.start,
      resolved.end,
      resolved.seedTx,
      resolved.seedIndex,
    ]),
  );
  const utxo: UTxO = {
    input: { txHash: resolved.id, outputIndex: 0 },
    output: {
      address: SCRIPT_ADDRESS,
      amount: [
        { unit: "lovelace", quantity: String(resolved.total) },
        { unit: `${NFT_POLICY_ID}${receipt}`, quantity: "1" },
      ],
      plutusData: streamDatum(resolved),
    },
  };
  return {
    utxo,
    sender: COMPANY_PKH,
    recipient: WORKER_PKH,
    total: resolved.total,
    start: resolved.start,
    end: resolved.end,
    withdrawn: resolved.withdrawn,
    seedTx: resolved.seedTx,
    seedIndex: resolved.seedIndex,
  };
}

export const SETTINGS_UTXO: UTxO = {
  input: {
    txHash: "305984a6bfe77d79fbca000ac1dd10ae8ed065457265338330c3211dafd0cd03",
    outputIndex: 1,
  },
  output: {
    address: SETTINGS_ADDRESS,
    amount: [
      { unit: "lovelace", quantity: "1500000" },
      { unit: SETTINGS_UNIT, quantity: "1" },
    ],
  },
};

export function payerUtxos(address = WORKER_ADDRESS, lovelaces = [10_000_000, 5_000_000]): UTxO[] {
  return lovelaces.map((lovelace, index) => ({
    input: { txHash: `${index === 0 ? "aa" : "bb"}`.repeat(32), outputIndex: 0 },
    output: {
      address,
      amount: [{ unit: "lovelace", quantity: String(lovelace) }],
    },
  }));
}

export function makeViewStream(overrides: Partial<ViewStream> = {}): ViewStream {
  return {
    id: "6ba046d57a40ff0ed984bc522292dcfc70ff2322e42e3ee795c9f11f4487c6e7",
    sender: COMPANY_PKH,
    recipient: WORKER_PKH,
    total: 100_000_000,
    start: STREAM_START,
    end: STREAM_END,
    withdrawn: 0,
    status: "active",
    ...overrides,
    seedTx: overrides.seedTx ?? SEED_TX,
    seedIndex: overrides.seedIndex ?? SEED_INDEX,
  };
}
