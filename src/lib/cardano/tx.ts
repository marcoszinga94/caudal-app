import {
  guard,
  mConStr0,
  mConStr1,
  mConStr2,
  mint,
  output,
  referenceInput,
  spend,
  toUtxo,
  TxBuilder,
  validity,
  type BuiltTx,
  type PayerSnapshot,
  type Signer,
  type TxPart,
  type TxWallet,
  type UTxO,
  type Utxo,
} from "@meshsdk/core";

import { config, NETWORK } from "./config";
import { accruedAt, clearProviderCache, lovelaceOf, type ChainStream } from "./chain";
import { getProvider } from "./chain";
import {
  creationFeeLovelace,
  MAX_STREAM_LOVELACE,
  MIN_PAYOUT_LOVELACE,
  MIN_STREAM_LOVELACE,
} from "../app/model";
import { UserFacingError } from "../app/errors";
import { streamReceipt } from "./receipt";
import { paramsFromEnv, streamScript, type StreamScript } from "./scripts";

export { streamReceipt };

// Construcción de las transacciones del protocolo. Cada función devuelve un
// `BuiltTx` sin firmar: la UI llama `sign()` y `submit()` con la wallet CIP-30.
//
// El datum es `Constr 0 [sender, recipient, total, start, end, withdrawn]`
// (lovelace y POSIX ms), el mismo orden que `StreamDatum` en Aiken.

export const DAY_MS = 86_400_000;

const MIN_CONTINUATION = 1_500_000;

// El validador usa el lower bound de validez como "ahora", pero Mesh evalúa
// el script antes de aplicar la validez, así que la evaluación previa ve un
// rango sin bound y falla. Desactivamos esa evaluación y damos ExUnits fijos:
// el ledger evalúa la transacción final, que sí lleva el intervalo.
const EX_UNITS = { mem: 500_000, steps: 200_000_000 };

// Claim usa el lower bound de la validez como "ahora" y exige que el datum de
// continuación coincida al lovelace. El bound se expresa en slots
// (preprod/mainnet: 1 s), así que anclamos el tiempo al inicio del slot y usamos ese
// mismo instante para calcular lo devengado.
const VALIDITY_WINDOW_MS = 15 * 60_000;

// Cancel liquida al upper bound: el ledger garantiza que el tiempo real de
// validación no lo supera, así que una empresa no puede forjar un lower en el
// pasado para subpagar. Una ventana corta acota el sobrepago; el validador
// acepta como máximo 30 minutos.
export const CANCEL_VALIDITY_WINDOW_MS = 5 * 60_000;
const MAX_CANCEL_VALIDITY_WINDOW_MS = 30 * 60_000;

// El lower bound se corre un minuto al pasado: el validador congela "ahora" en
// ese slot y así la transacción es válida apenas se envía, aunque el reloj del
// navegador vaya unos segundos adelante del nodo.
const VALIDITY_MARGIN_MS = 60_000;

const slotAlignedNow = (): number => Math.floor((Date.now() - VALIDITY_MARGIN_MS) / 1000) * 1000;

export type ProgressKey = "preparingClaim" | "preparingCancel" | "walletReady";
export type Progress = (key: ProgressKey | null) => void;

type StreamTxOptions = {
  script?: StreamScript;
  onProgress?: Progress;
};

const isAdaOnly = (utxo: Utxo): boolean =>
  Object.entries(utxo.value).every(([unit, quantity]) => unit === "lovelace" || quantity === 0n);

const hasCollateral = (utxos: readonly Utxo[]): boolean =>
  utxos.some((utxo) => isAdaOnly(utxo) && utxo.value.lovelace >= 5_000_000n);

/** La wallet CIP-30 firma; el tipo de Mesh deja `signTx` opcional. */
const signerOf = (wallet: TxWallet): Signer => wallet as unknown as Signer;

type SnapshotWallet = TxWallet & {
  changeAddress?: string;
  utxos?: readonly Utxo[];
};

/**
 * UTxOs frescos para armar la transacción. La wallet CIP-30 devuelve su lista
 * cacheada: después de partir el colateral todavía puede ofrecer el UTxO que
 * esa misma partición gastó. Para una wallet real se leen del provider.
 */
async function freshPayer(wallet: TxWallet): Promise<PayerSnapshot> {
  const snapshotWallet = wallet as SnapshotWallet;
  if (typeof snapshotWallet.changeAddress === "string" && Array.isArray(snapshotWallet.utxos)) {
    return {
      changeAddress: snapshotWallet.changeAddress,
      utxos: snapshotWallet.utxos.map(toUtxo),
    };
  }
  const changeAddress = await wallet.getChangeAddress();
  return builder().readPayer(changeAddress);
}

function buildWithSnapshot(parts: TxPart[], snapshot: PayerSnapshot): Promise<BuiltTx> {
  // El builder elige el colateral del mismo snapshot fresco y lo excluye de
  // los inputs; así no repite el UTxO que la wallet cacheada ya gastó.
  return builder().build(parts, {
    payer: { changeAddress: snapshot.changeAddress, utxos: snapshot.utxos },
  });
}

/**
 * Un gasto de script necesita un UTxO para el colateral y otro para el fee.
 * Si la wallet tiene uno solo, manda 5 ADA a su propia dirección para partir
 * el UTxO y espera a que la transacción se incluya.
 */
async function prepareWallet(
  wallet: TxWallet,
  action: "create" | "claim" | "cancel",
  onProgress?: Progress,
): Promise<void> {
  clearProviderCache();
  const snapshot = await freshPayer(wallet);
  if (snapshot.utxos.length >= 2 && hasCollateral(snapshot.utxos)) return;

  const total = snapshot.utxos.reduce((sum, utxo) => sum + utxo.value.lovelace, 0n);
  if (snapshot.utxos.length === 0 || total < 8_000_000n) {
    throw new UserFacingError("walletCollateralNeeded");
  }

  onProgress?.(action === "cancel" ? "preparingCancel" : "preparingClaim");

  const split = await builder().build(
    [
      output({
        address: snapshot.changeAddress,
        value: { lovelace: 5_000_000n },
        label: "collateral",
      }),
    ],
    { payer: { changeAddress: snapshot.changeAddress, utxos: snapshot.utxos } },
  );
  await split.sign({ signers: signerOf(wallet) });
  try {
    await split.submit();
  } catch {
    // Puede haber entrado igual; la inclusión de abajo decide.
  }
  try {
    await split.awaitInclusion({ timeoutMs: 120_000, pollMs: 3_000 });
  } catch {
    // Si no la encontramos a tiempo, seguimos; el chequeo de abajo decide.
  }
  clearProviderCache();

  const after = await freshPayer(wallet);
  if (after.utxos.length < 2 || !hasCollateral(after.utxos)) {
    throw new UserFacingError("walletNotReady");
  }
  onProgress?.("walletReady");
}

type DatumFields = {
  sender: string;
  recipient: string;
  total: number;
  start: number;
  end: number;
  withdrawn: number;
  seedTx: string;
  seedIndex: number;
};

// En Mesh, los strings de `Data` son bytes (hex) y los números, enteros.
const streamDatum = (fields: DatumFields) =>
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

function builder(): TxBuilder {
  return new TxBuilder({ network: NETWORK, provider: getProvider(), evaluator: null });
}

export type StreamSeed = { txHash: string; outputIndex: number };

/** UTxO más chico con ADA suficiente para servir de semilla única. */
function pickSeed(utxos: readonly Utxo[]): StreamSeed | null {
  const adaOnly = utxos.filter((utxo) => isAdaOnly(utxo) && utxo.value.lovelace >= 2_000_000n);
  const candidates = adaOnly.length > 0 ? [...adaOnly] : [...utxos];
  candidates.sort((a, b) => Number(a.value.lovelace - b.value.lovelace));
  const seed = candidates[0];
  return seed ? { txHash: seed.txHash, outputIndex: seed.outputIndex } : null;
}

export function createStreamParts(
  input: {
    senderPkh: string;
    recipientPkh: string;
    totalLovelace: number;
    days: number;
    seed: StreamSeed;
  },
  script: StreamScript = streamScript(),
  now = Date.now(),
  createFeeBps = config.createFeeBps,
  settings?: UTxO,
): TxPart[] {
  if (
    !Number.isSafeInteger(input.totalLovelace) ||
    input.totalLovelace < MIN_STREAM_LOVELACE ||
    input.totalLovelace > MAX_STREAM_LOVELACE
  ) {
    throw new UserFacingError("streamAmountRange");
  }
  if (!Number.isInteger(input.days) || input.days < 1 || input.days > 365) {
    throw new UserFacingError("streamDurationRange");
  }

  const end = now + input.days * DAY_MS;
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
    // La semilla se gasta en esta tx y queda comprometida en el datum/recibo:
    // no puede reutilizarse para otra stream.
    spend.pubKey({
      utxo: { txHash: input.seed.txHash, outputIndex: input.seed.outputIndex },
      label: "seed",
    }),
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
      script: { code: script.nftCode, version: "V3" },
      redeemer: { data: mConStr0([]), exUnits: EX_UNITS },
      assets: { [receipt]: 1n },
      label: "stream-nft",
    }),
    // La policy exige la firma del sender (required signer).
    guard.pubKey({ keyHash: input.senderPkh, label: "sender" }),
  ];

  // La policy consulta Settings para rechazar aperturas cuando el protocolo
  // está pausado. Los cobros no dependen de esta lectura.
  if (settings) {
    parts.push(referenceInput({ utxo: settings, label: "settings" }));
  }

  // La comisión se cobra una sola vez, al abrir la stream, y la paga la
  // empresa además del monto bloqueado. Si no llega al min-UTxO, se condona.
  const fee = creationFeeLovelace(input.totalLovelace, createFeeBps);
  if (fee > 0 && config.treasuryAddress) {
    parts.push(
      output({
        address: config.treasuryAddress,
        value: { lovelace: BigInt(fee) },
        label: "create-fee",
      }),
    );
  }

  return parts;
}

export async function createStreamTx(
  wallet: TxWallet,
  input: { senderPkh: string; recipientPkh: string; totalLovelace: number; days: number },
): Promise<BuiltTx> {
  await prepareWallet(wallet, "create");
  const snapshot = await freshPayer(wallet);
  const seed = pickSeed(snapshot.utxos);
  if (!seed) throw new UserFacingError("walletSeedNeeded");
  const settings = await requireSettingsUtxo();
  return buildWithSnapshot(
    createStreamParts(
      { ...input, seed },
      streamScript(),
      Date.now(),
      config.createFeeBps,
      settings,
    ),
    snapshot,
  );
}

export function claimStreamParts(
  stream: ChainStream,
  script: StreamScript,
  recipientAddress: string,
  now: number,
): TxPart[] {
  const accrued = accruedAt(stream.total, stream.start, stream.end, now);
  const owed = accrued - stream.withdrawn;
  if (owed <= 0) throw new UserFacingError("nothingAccrued");

  const remaining = lovelaceOf(stream.utxo) - owed;
  if (remaining < MIN_CONTINUATION) {
    throw new UserFacingError("payoutBelowMin");
  }
  if (owed < MIN_PAYOUT_LOVELACE) {
    throw new UserFacingError("payoutNotEnough");
  }

  return [
    validity({ from: now, until: now + VALIDITY_WINDOW_MS }),
    guard.pubKey({ keyHash: stream.recipient, label: "recipient" }),
    spend.plutus({
      utxo: stream.utxo,
      script: { code: script.code, version: "V3" },
      redeemer: { data: mConStr0([]), exUnits: EX_UNITS },
      label: "stream",
    }),
    output({ address: recipientAddress, value: { lovelace: BigInt(owed) }, label: "pay" }),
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

/**
 * Cobro final: al terminar la stream, el trabajador cobra todo, quema el NFT y
 * cierra el contrato sin depender de la empresa. Si lo que queda no llega al
 * mínimo de salida, la wallet del trabajador cubre la diferencia y la recupera
 * dentro del mismo pago.
 */
export function claimFinalStreamParts(
  stream: ChainStream,
  script: StreamScript,
  recipientAddress: string,
  now: number,
): TxPart[] {
  if (now < stream.end) throw new UserFacingError("streamNotFinished");
  const accrued = accruedAt(stream.total, stream.start, stream.end, now);
  const owed = accrued - stream.withdrawn;
  if (owed <= 0) throw new UserFacingError("nothingAccrued");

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
  if (held === "0") {
    throw new UserFacingError("streamNoReceipt");
  }

  const payout = Math.max(owed, MIN_PAYOUT_LOVELACE);
  return [
    validity({ from: now, until: now + VALIDITY_WINDOW_MS }),
    guard.pubKey({ keyHash: stream.recipient, label: "recipient" }),
    spend.plutus({
      utxo: stream.utxo,
      script: { code: script.code, version: "V3" },
      redeemer: { data: mConStr2([]), exUnits: EX_UNITS },
      label: "stream",
    }),
    mint.plutus({
      script: { code: script.nftCode, version: "V3" },
      redeemer: { data: mConStr1([]), exUnits: EX_UNITS },
      assets: { [receipt]: -BigInt(held) },
      label: "stream-nft-burn",
    }),
    output({ address: recipientAddress, value: { lovelace: BigInt(payout) }, label: "pay" }),
  ];
}

export async function claimStreamTx(
  wallet: TxWallet,
  stream: ChainStream,
  recipientAddress: string,
  options: StreamTxOptions = {},
): Promise<BuiltTx> {
  const script = options.script ?? streamScript();
  await prepareWallet(wallet, "claim", options.onProgress);
  const now = slotAlignedNow();
  const final = Date.now() >= stream.end;
  const parts = final
    ? claimFinalStreamParts(stream, script, recipientAddress, Math.max(now, stream.end))
    : claimStreamParts(stream, script, recipientAddress, now);
  return buildWithSnapshot(parts, await freshPayer(wallet));
}

/** Lo que paga la empresa al cancelar: lo devengado, con el mínimo de salida. */
export const cancelPayoutLovelace = (owed: number): number =>
  owed > 0 ? Math.max(owed, MIN_PAYOUT_LOVELACE) : 0;

export function cancelStreamParts(
  stream: ChainStream,
  script: StreamScript,
  recipientAddress: string,
  now: number,
): TxPart[] {
  if (CANCEL_VALIDITY_WINDOW_MS > MAX_CANCEL_VALIDITY_WINDOW_MS) {
    throw new Error("The cancel validity window exceeds the on-chain maximum");
  }
  // El contrato liquida Cancel con el upper bound; pagamos lo devengado allí.
  const until = now + CANCEL_VALIDITY_WINDOW_MS;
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
  if (held === "0") {
    throw new UserFacingError("streamNoReceipt");
  }

  const parts: TxPart[] = [
    validity({ from: now, until }),
    guard.pubKey({ keyHash: stream.sender, label: "sender" }),
    spend.plutus({
      utxo: stream.utxo,
      script: { code: script.code, version: "V3" },
      redeemer: { data: mConStr1([]), exUnits: EX_UNITS },
      label: "stream",
    }),
    mint.plutus({
      script: { code: script.nftCode, version: "V3" },
      redeemer: { data: mConStr1([]), exUnits: EX_UNITS },
      assets: { [receipt]: -BigInt(held) },
      label: "stream-nft-burn",
    }),
  ];

  const payout = cancelPayoutLovelace(owed);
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

export async function cancelStreamTx(
  wallet: TxWallet,
  stream: ChainStream,
  recipientAddress: string,
  options: StreamTxOptions = {},
): Promise<BuiltTx> {
  const script = options.script ?? streamScript();
  await prepareWallet(wallet, "cancel", options.onProgress);
  const parts = cancelStreamParts(stream, script, recipientAddress, slotAlignedNow());
  return buildWithSnapshot(parts, await freshPayer(wallet));
}

async function requireSettingsUtxo(): Promise<UTxO> {
  const { fetchSettingsUtxo } = await import("./chain");
  const utxo = await fetchSettingsUtxo();
  if (!utxo) {
    throw new UserFacingError("settingsMissing", { network: NETWORK });
  }
  return utxo;
}

export const scriptInfo = (): StreamScript => streamScript(paramsFromEnv());
