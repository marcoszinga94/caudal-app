import {
  applyParamsToScript,
  builtinByteString,
  deserializeAddress,
  deserializeDatum,
  guard,
  integer,
  mConStr0,
  mConStr1,
  mConStr2,
  mint,
  output,
  referenceInput,
  resolveDataHash,
  resolveScriptHash,
  spend,
  TxBuilder,
  validity,
  type BuiltTx,
  type NetworkInput,
  type TxPart,
  type TxWallet,
  type UTxO,
  type Utxo,
} from "@meshsdk/core";

import { bundledBlueprint } from "./blueprint.generated.js";
import { chainTime } from "./settings.js";
import { findSettingsUtxo, findValidator, type ChainProvider, type SettingsRef } from "./types.js";

// Off-chain bindings for the Caudal stream protocol. Pure script derivation
// and transaction parts live here, so the same code can be used by the CLI,
// the integration test and a frontend. The on-chain blueprint is bundled at
// build time from ../blueprint/plutus.json.

const LANGUAGE_VERSION = "V3" as const;
const DAY_MS = 86_400_000;
const MIN_STREAM_LOVELACE = 10_000_000;
const MAX_STREAM_LOVELACE = 1_000_000_000_000_000;
const MIN_CONTINUATION = 1_500_000;
const MIN_PAYOUT_LOVELACE = 1_500_000;
const MIN_TREASURY_OUTPUT = 1_500_000;
const VALIDITY_WINDOW_MS = 15 * 60_000;
// Cancel settles at the upper bound of the validity range (the ledger
// guarantees it is not earlier than the real chain time), so a very wide
// window would overpay the worker. The validator accepts up to 30 minutes.
const MAX_CANCEL_VALIDITY_WINDOW_MS = 30 * 60_000;
// The validator freezes "now" at the lower bound of the validity range. Use a
// small margin so a browser/clock skew doesn't make the tx invalid on submit.
const VALIDITY_MARGIN_MS = 60_000;
// The app disables Mesh's pre-evaluation because the validator depends on the
// validity range. The ledger evaluates the final transaction; fixed ExUnits
// are enough for this contract.
const EX_UNITS = { mem: 500_000, steps: 200_000_000 };

/** Whether a blueprint was bundled into this build. */
export const hasBundledBlueprint = (): boolean => bundledBlueprint !== null;

export type StreamSeed = { txHash: string; outputIndex: number };

export type StreamScript = {
  /** CBOR of the stream validator with its parameters applied. */
  code: string;
  /** Script hash (payment credential of the stream address). */
  hash: string;
  /** Script address on the configured network. */
  address: string;
  /** Policy id of the receipt NFT. */
  nftPolicyId: string;
  /** CBOR of the receipt minting policy. */
  nftCode: string;
};

export type ChainStream = {
  utxo: UTxO;
  sender: string;
  recipient: string;
  /** Total lovelace of the stream. */
  total: number;
  start: number;
  end: number;
  withdrawn: number;
  /** Seed UTxO consumed at creation; it identifies the receipt NFT. */
  seedTx: string;
  seedIndex: number;
};

export type StreamReceiptFields = {
  sender: string;
  recipient: string;
  total: number;
  start: number;
  end: number;
  seedTx: string;
  seedIndex: number;
};

export type StreamContractInput = {
  provider: ChainProvider;
  network: NetworkInput;
  wallet: TxWallet;
  settings: SettingsRef;
  /** Base/enterprise address that receives the creation fee. */
  treasuryAddress: string;
  /** Creation fee in basis points (75 = 0.75%). */
  createFeeBps?: number;
  /** Fee charged on claim/cancel; Caudal's validator uses 0. */
  streamFeeBps?: number;
  /**
   * Validity window for claims/cancels. The app uses 15 minutes on public
   * networks; a fresh Yaci devnet has a short forecast horizon, so tests use
   * a smaller window.
   */
  validityWindowMs?: number;
};

/**
 * The receipt NFT's asset name: hash of the immutable datum fields plus the
 * seed UTxO. Aiken calculates the same value with
 * `blake2b_256(serialise_data(StreamReceipt { .. }))`.
 */
export const streamReceipt = (fields: StreamReceiptFields): string =>
  resolveDataHash(
    mConStr0([
      fields.sender,
      fields.recipient,
      fields.total,
      fields.start,
      fields.end,
      fields.seedTx,
      fields.seedIndex,
    ]),
  );

const streamDatum = (fields: StreamReceiptFields & { withdrawn: number }) =>
  mConStr0([
    fields.sender,
    fields.recipient,
    fields.total,
    fields.start,
    fields.end,
    fields.withdrawn,
    fields.seedTx,
    fields.seedIndex,
  ]);

const assetValue = (
  lovelace: bigint,
  assets: readonly { unit: string; quantity: string }[] = [],
): { lovelace: bigint } & Record<string, bigint> => {
  const value: { lovelace: bigint } & Record<string, bigint> = { lovelace };
  for (const asset of assets) {
    if (asset.unit === "lovelace" || asset.quantity === "0") continue;
    value[asset.unit] = BigInt(asset.quantity);
  }
  return value;
};

const isAdaOnly = (utxo: Utxo): boolean =>
  Object.entries(utxo.value).every(([unit, quantity]) => unit === "lovelace" || quantity === 0n);

/** Smallest ADA-only UTxO with enough ADA to serve as the unique seed. */
function pickSeed(utxos: readonly Utxo[]): StreamSeed | null {
  const adaOnly = utxos.filter((utxo) => isAdaOnly(utxo) && utxo.value.lovelace >= 2_000_000n);
  const candidates = adaOnly.length > 0 ? [...adaOnly] : [...utxos];
  candidates.sort((a, b) => Number(a.value.lovelace - b.value.lovelace));
  const seed = candidates[0];
  return seed ? { txHash: seed.txHash, outputIndex: seed.outputIndex } : null;
}

export function lovelaceOf(utxo: UTxO): number {
  const ada = utxo.output.amount.find((asset) => asset.unit === "lovelace");
  return Number(ada?.quantity ?? 0);
}

export function accruedAt(total: number, start: number, end: number, now: number): number {
  if (end <= start) return total;
  const at = Math.min(Math.max(now, start), end);
  return Number((BigInt(total) * BigInt(at - start)) / BigInt(end - start));
}

/** Creation fee in lovelace, or 0 if the output wouldn't reach the min-UTxO. */
export function creationFeeLovelace(total: number, feeBps: number): number {
  const fee = Number((BigInt(total) * BigInt(feeBps)) / 10_000n);
  return fee >= MIN_TREASURY_OUTPUT ? fee : 0;
}

type PlutusJson = {
  constructor?: number;
  fields?: PlutusJson[];
  bytes?: string;
  int?: number | bigint;
};

const asBytes = (value: PlutusJson | undefined): string => value?.bytes ?? "";
const asInt = (value: PlutusJson | undefined): number => Number(value?.int ?? 0);

export function decodeStreamDatum(utxo: UTxO, cbor: string): ChainStream {
  const json = deserializeDatum<PlutusJson>(cbor);
  const fields = json.fields ?? [];
  if (fields.length < 8) {
    throw new Error(
      `Invalid stream datum: expected 8 fields, got ${fields.length} (${cbor.slice(0, 120)})`,
    );
  }
  return {
    utxo,
    sender: asBytes(fields[0]),
    recipient: asBytes(fields[1]),
    total: asInt(fields[2]),
    start: asInt(fields[3]),
    end: asInt(fields[4]),
    withdrawn: asInt(fields[5]),
    seedTx: asBytes(fields[6]),
    seedIndex: asInt(fields[7]),
  };
}

export class StreamContract {
  private readonly provider: ChainProvider;
  private readonly wallet: TxWallet;
  private readonly settings: SettingsRef;
  private readonly treasuryAddress: string;
  private readonly treasuryPkh: string;
  private readonly createFeeBps: number;
  private readonly streamFeeBps: number;
  private readonly validityWindowMs: number;
  private readonly builder: TxBuilder;
  private readonly createBuilder: TxBuilder;
  private scriptCache: StreamScript | null = null;

  constructor(input: StreamContractInput) {
    this.provider = input.provider;
    this.wallet = input.wallet;
    this.settings = input.settings;
    this.treasuryAddress = input.treasuryAddress;
    this.createFeeBps = input.createFeeBps ?? 75;
    this.streamFeeBps = input.streamFeeBps ?? 0;
    this.validityWindowMs = input.validityWindowMs ?? VALIDITY_WINDOW_MS;
    // Claims/cancels use a validity range: Mesh's pre-evaluation would see no
    // bound and fail, so those build with evaluation off and fixed ExUnits.
    this.builder = new TxBuilder({
      network: input.network,
      provider: input.provider,
      evaluator: null,
    });
    // Creation mints the receipt and reads Settings; local evaluation catches
    // a paused protocol (and other script errors) before signing.
    this.createBuilder = new TxBuilder({
      network: input.network,
      provider: input.provider,
    });

    const { pubKeyHash } = deserializeAddress(input.treasuryAddress);
    if (!pubKeyHash) {
      throw new Error(
        "treasuryAddress must be a payment (key) address: the fee output cannot be paid to a script.",
      );
    }
    this.treasuryPkh = pubKeyHash;
  }

  /** Derive the receipt policy and the stream address from the bundle. */
  getScripts(): StreamScript {
    if (this.scriptCache) return this.scriptCache;

    const nftCode = applyParamsToScript(
      findValidator(bundledBlueprint, "stream_nft.mint"),
      [
        builtinByteString(this.treasuryPkh),
        integer(this.createFeeBps),
        builtinByteString(this.settings.policyId),
        // SettingsRef.tokenName is the hex asset name (e.g. "73657474696e6773").
        builtinByteString(this.settings.tokenName),
      ],
      "JSON",
    );
    const nftPolicyId = resolveScriptHash(nftCode, LANGUAGE_VERSION);

    const code = applyParamsToScript(
      findValidator(bundledBlueprint, "stream.spend"),
      [
        builtinByteString(nftPolicyId),
        integer(this.streamFeeBps),
        builtinByteString(this.treasuryPkh),
      ],
      "JSON",
    );
    const hash = resolveScriptHash(code, LANGUAGE_VERSION);
    const address = this.builder.scriptAddress({
      code,
      version: LANGUAGE_VERSION,
    });

    this.scriptCache = { code, hash, address, nftPolicyId, nftCode };
    return this.scriptCache;
  }

  private script(): StreamScript {
    return this.getScripts();
  }

  /** The chain's latest block time (POSIX ms), or the local clock. */
  private async chainNow(): Promise<number> {
    try {
      return await chainTime(this.provider);
    } catch {
      return Date.now();
    }
  }

  /** A safe lower bound for a validity range: chain time minus a margin. */
  private async validityNow(): Promise<number> {
    return (await this.chainNow()) - VALIDITY_MARGIN_MS;
  }

  private async senderPkh(): Promise<string> {
    const { pubKeyHash } = deserializeAddress(await this.wallet.getChangeAddress());
    if (!pubKeyHash) throw new Error("The wallet's change address has no payment key");
    return pubKeyHash;
  }

  /**
   * Pure parts for opening a stream. The caller supplies the seed UTxO, the
   * Settings reference UTxO and "now"; no network access happens here.
   */
  createStreamParts(
    input: {
      senderPkh: string;
      recipientPkh: string;
      totalLovelace: number;
      durationMs: number;
      seed: StreamSeed;
    },
    script: StreamScript,
    now: number,
    settings: UTxO,
  ): TxPart[] {
    if (
      !Number.isSafeInteger(input.totalLovelace) ||
      input.totalLovelace < MIN_STREAM_LOVELACE ||
      input.totalLovelace > MAX_STREAM_LOVELACE
    ) {
      throw new Error(
        `Stream amount must be between ${MIN_STREAM_LOVELACE} and ${MAX_STREAM_LOVELACE} lovelace`,
      );
    }
    if (!Number.isSafeInteger(input.durationMs) || input.durationMs < 1_000) {
      throw new Error("Stream duration must be at least one second");
    }

    const end = now + input.durationMs;
    const receipt = streamReceipt({
      sender: input.senderPkh,
      recipient: input.recipientPkh,
      total: input.totalLovelace,
      start: now,
      end,
      seedTx: input.seed.txHash,
      seedIndex: input.seed.outputIndex,
    });
    const nftUnit = `${script.nftPolicyId}${receipt}`;

    const parts: TxPart[] = [
      // The seed is spent here and committed to the datum/receipt: it cannot
      // be reused for another stream.
      spend.pubKey({ utxo: input.seed, label: "seed" }),
      output({
        address: script.address,
        value: assetValue(BigInt(input.totalLovelace), [{ unit: nftUnit, quantity: "1" }]),
        datum: {
          type: "inline",
          data: streamDatum({
            sender: input.senderPkh,
            recipient: input.recipientPkh,
            total: input.totalLovelace,
            start: now,
            end,
            withdrawn: 0,
            seedTx: input.seed.txHash,
            seedIndex: input.seed.outputIndex,
          }),
        },
        label: "stream",
      }),
      mint.plutus({
        script: { code: script.nftCode, version: LANGUAGE_VERSION },
        redeemer: { data: mConStr0([]), exUnits: EX_UNITS },
        assets: { [receipt]: 1n },
        label: "stream-nft",
      }),
      guard.pubKey({ keyHash: input.senderPkh, label: "sender" }),
      // The mint reads Settings from this reference input: while paused, new
      // streams are rejected. Claims never read Settings.
      referenceInput({ utxo: settings, label: "settings" }),
    ];

    const fee = creationFeeLovelace(input.totalLovelace, this.createFeeBps);
    if (fee > 0) {
      parts.push(
        output({
          address: this.treasuryAddress,
          value: { lovelace: BigInt(fee) },
          label: "create-fee",
        }),
      );
    }

    return parts;
  }

  /**
   * Build an unsigned stream-opening transaction. The wallet pays, signs and
   * receives the change; the receipt NFT is locked with the stream.
   */
  async createStream(input: {
    recipientPkh: string;
    totalLovelace: number;
    durationMs: number;
  }): Promise<BuiltTx> {
    const senderPkh = await this.senderPkh();
    const { utxos } = await this.createBuilder.readPayer(this.wallet);
    const seed = pickSeed(utxos);
    if (!seed) throw new Error("No UTxO available to use as the stream seed");

    const settings = await findSettingsUtxo(this.provider, this.settings);
    if (!settings) {
      throw new Error(
        `Settings UTxO not found at ${this.settings.address}. ` +
          "Launch the Settings instance first (`just settings-init`).",
      );
    }

    const now = await this.chainNow();
    const parts = this.createStreamParts(
      { ...input, senderPkh, seed },
      this.script(),
      now,
      settings,
    );
    return this.createBuilder.build(parts, { payer: this.wallet });
  }

  /** Parts for a partial claim; the stream stays open with updated state. */
  claimStreamParts(
    stream: ChainStream,
    script: StreamScript,
    recipientAddress: string,
    now: number,
  ): TxPart[] {
    const accrued = accruedAt(stream.total, stream.start, stream.end, now);
    const owed = accrued - stream.withdrawn;
    if (owed <= 0) throw new Error("Nothing has accrued yet");

    const remaining = lovelaceOf(stream.utxo) - owed;
    if (remaining < MIN_CONTINUATION) {
      throw new Error("The remaining stream balance would be below the min-UTxO");
    }
    if (owed < MIN_PAYOUT_LOVELACE) {
      throw new Error("The claim is below the minimum payout");
    }

    return [
      validity({ from: now, until: now + this.validityWindowMs }),
      guard.pubKey({ keyHash: stream.recipient, label: "recipient" }),
      spend.plutus({
        utxo: stream.utxo,
        script: { code: script.code, version: LANGUAGE_VERSION },
        redeemer: { data: mConStr0([]), exUnits: EX_UNITS },
        label: "stream",
      }),
      output({
        address: recipientAddress,
        value: { lovelace: BigInt(owed) },
        label: "pay",
      }),
      output({
        address: script.address,
        value: assetValue(
          BigInt(remaining),
          stream.utxo.output.amount.filter((asset) => asset.unit !== "lovelace"),
        ),
        datum: {
          type: "inline",
          data: streamDatum({
            sender: stream.sender,
            recipient: stream.recipient,
            total: stream.total,
            start: stream.start,
            end: stream.end,
            withdrawn: accrued,
            seedTx: stream.seedTx,
            seedIndex: stream.seedIndex,
          }),
        },
        label: "next",
      }),
    ];
  }

  /** Parts for the final claim: pays the remainder, burns the NFT and closes. */
  claimFinalStreamParts(
    stream: ChainStream,
    script: StreamScript,
    recipientAddress: string,
    now: number,
  ): TxPart[] {
    if (now < stream.end) throw new Error("The stream has not finished yet");
    const accrued = accruedAt(stream.total, stream.start, stream.end, now);
    const owed = accrued - stream.withdrawn;
    if (owed <= 0) throw new Error("Nothing left to claim");

    const receipt = streamReceipt({
      sender: stream.sender,
      recipient: stream.recipient,
      total: stream.total,
      start: stream.start,
      end: stream.end,
      seedTx: stream.seedTx,
      seedIndex: stream.seedIndex,
    });
    const nftUnit = `${script.nftPolicyId}${receipt}`;
    const held = stream.utxo.output.amount.find((asset) => asset.unit === nftUnit)?.quantity ?? "0";
    if (held === "0") throw new Error("The stream UTxO has no receipt NFT");

    const payout = Math.max(owed, MIN_PAYOUT_LOVELACE);
    return [
      validity({ from: now, until: now + this.validityWindowMs }),
      guard.pubKey({ keyHash: stream.recipient, label: "recipient" }),
      spend.plutus({
        utxo: stream.utxo,
        script: { code: script.code, version: LANGUAGE_VERSION },
        redeemer: { data: mConStr2([]), exUnits: EX_UNITS },
        label: "stream",
      }),
      mint.plutus({
        script: { code: script.nftCode, version: LANGUAGE_VERSION },
        redeemer: { data: mConStr1([]), exUnits: EX_UNITS },
        assets: { [receipt]: -BigInt(held) },
        label: "stream-nft-burn",
      }),
      output({
        address: recipientAddress,
        value: { lovelace: BigInt(payout) },
        label: "pay",
      }),
    ];
  }

  /**
   * Parts for a cancellation: pays the accrued amount and burns the NFT.
   *
   * `now` is the lower bound. The on-chain validator settles `Cancel` at the
   * upper bound (`now + validityWindowMs`), so the payout is computed there:
   * the ledger guarantees the upper is not earlier than the real chain time,
   * which prevents a sender from forging a lower bound to underpay. The window
   * is capped on-chain at 30 minutes to bound the overpayment.
   */
  cancelStreamParts(
    stream: ChainStream,
    script: StreamScript,
    recipientAddress: string,
    now: number,
  ): TxPart[] {
    if (this.validityWindowMs > MAX_CANCEL_VALIDITY_WINDOW_MS) {
      throw new Error(`Cancel validity window must not exceed ${MAX_CANCEL_VALIDITY_WINDOW_MS} ms`);
    }
    const until = now + this.validityWindowMs;
    const accrued = accruedAt(stream.total, stream.start, stream.end, until);
    const owed = Math.max(accrued - stream.withdrawn, 0);

    const receipt = streamReceipt({
      sender: stream.sender,
      recipient: stream.recipient,
      total: stream.total,
      start: stream.start,
      end: stream.end,
      seedTx: stream.seedTx,
      seedIndex: stream.seedIndex,
    });
    const nftUnit = `${script.nftPolicyId}${receipt}`;
    const held = stream.utxo.output.amount.find((asset) => asset.unit === nftUnit)?.quantity ?? "0";
    if (held === "0") throw new Error("The stream UTxO has no receipt NFT");

    const parts: TxPart[] = [
      validity({ from: now, until }),
      guard.pubKey({ keyHash: stream.sender, label: "sender" }),
      spend.plutus({
        utxo: stream.utxo,
        script: { code: script.code, version: LANGUAGE_VERSION },
        redeemer: { data: mConStr1([]), exUnits: EX_UNITS },
        label: "stream",
      }),
      mint.plutus({
        script: { code: script.nftCode, version: LANGUAGE_VERSION },
        redeemer: { data: mConStr1([]), exUnits: EX_UNITS },
        assets: { [receipt]: -BigInt(held) },
        label: "stream-nft-burn",
      }),
    ];

    const payout = owed > 0 ? Math.max(owed, MIN_PAYOUT_LOVELACE) : 0;
    if (payout > 0) {
      parts.push(
        output({
          address: recipientAddress,
          value: { lovelace: BigInt(payout) },
          label: "pay",
        }),
      );
    }

    return parts;
  }

  /**
   * Build an unsigned claim; it closes the stream if it has already ended.
   * `nowOverride` is for deterministic tests; production callers omit it.
   */
  async claimStream(
    streamUtxo: UTxO,
    recipientAddress: string,
    nowOverride?: number,
  ): Promise<BuiltTx> {
    const stream = this.decodeStream(streamUtxo);
    const chain = await this.chainNow();
    const now = nowOverride ?? chain - VALIDITY_MARGIN_MS;
    const parts =
      chain >= stream.end
        ? this.claimFinalStreamParts(
            stream,
            this.script(),
            recipientAddress,
            Math.max(now, stream.end),
          )
        : this.claimStreamParts(stream, this.script(), recipientAddress, now);
    return this.builder.build(parts, { payer: this.wallet });
  }

  /**
   * Build an unsigned cancellation; the wallet must be the stream's sender.
   * `nowOverride` is for deterministic tests; production callers omit it.
   */
  async cancelStream(
    streamUtxo: UTxO,
    recipientAddress: string,
    nowOverride?: number,
  ): Promise<BuiltTx> {
    const stream = this.decodeStream(streamUtxo);
    const now = nowOverride ?? (await this.validityNow());
    return this.builder.build(
      this.cancelStreamParts(stream, this.script(), recipientAddress, now),
      { payer: this.wallet },
    );
  }

  decodeStream(utxo: UTxO): ChainStream {
    const raw = utxo.output.plutusData;
    if (!raw) throw new Error("The UTxO has no inline datum");
    return decodeStreamDatum(utxo, raw);
  }

  /** The stream UTxO produced by a transaction, if any. */
  async getStreamUtxo(txHash: string): Promise<UTxO | undefined> {
    const utxos = await this.provider.fetchUTxOs(txHash);
    return utxos.find(
      (utxo) =>
        utxo.output.plutusData !== undefined && utxo.output.address === this.script().address,
    );
  }
}

export { DAY_MS, MAX_CANCEL_VALIDITY_WINDOW_MS, MIN_STREAM_LOVELACE, MIN_PAYOUT_LOVELACE };
