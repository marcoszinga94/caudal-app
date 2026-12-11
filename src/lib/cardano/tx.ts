import {
  guard,
  mConStr0,
  mConStr1,
  mint,
  output,
  referenceInput,
  spend,
  TxBuilder,
  validity,
  type BuiltTx,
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

// El validador usa el lower bound de la validez como "ahora" y exige que el
// datum de continuación coincida al lovelace. El bound se expresa en slots
// (preprod: 1 s), así que anclamos el tiempo al inicio del slot y usamos ese
// mismo instante para calcular lo devengado.
const VALIDITY_WINDOW_MS = 15 * 60_000;

// El lower bound se corre un minuto al pasado: el validador congela "ahora" en
// ese slot y así la transacción es válida apenas se envía, aunque el reloj del
// navegador vaya unos segundos adelante del nodo.
const VALIDITY_MARGIN_MS = 60_000;

const slotAlignedNow = (): number =>
  Math.floor((Date.now() - VALIDITY_MARGIN_MS) / 1000) * 1000;

export type Progress = (message: string | null) => void;

type StreamTxOptions = {
  script?: StreamScript;
  settingsUtxo?: UTxO;
  onProgress?: Progress;
};

const isAdaOnly = (utxo: Utxo): boolean =>
  Object.entries(utxo.value).every(([unit, quantity]) => unit === "lovelace" || quantity === 0n);

const hasCollateral = (utxos: readonly Utxo[]): boolean =>
  utxos.some((utxo) => isAdaOnly(utxo) && utxo.value.lovelace >= 5_000_000n);

/**
 * Un gasto de script necesita un UTxO para el colateral y otro para el fee.
 * Si la wallet tiene uno solo, manda 5 ADA a su propia dirección para partir
 * el UTxO y espera a que la transacción se incluya.
 */
async function prepareWallet(
  wallet: TxWallet,
  action: "claim" | "cancel",
  onProgress?: Progress,
): Promise<void> {
  clearProviderCache();
  const snapshot = await builder().readPayer(wallet);
  if (snapshot.utxos.length >= 2 && hasCollateral(snapshot.utxos)) return;

  const total = snapshot.utxos.reduce((sum, utxo) => sum + utxo.value.lovelace, 0n);
  if (snapshot.utxos.length === 0 || total < 8_000_000n) {
    throw new UserFacingError(
      "La wallet necesita al menos ~8 tADA para separar el colateral del fee. Mandale tADA y volvé a intentar.",
    );
  }

  onProgress?.(
    action === "claim"
      ? "Preparando tu wallet para recibir el contrato…"
      : "Preparando la wallet para cancelar el contrato…",
  );

  const split = await builder().build(
    [
      output({
        address: snapshot.changeAddress,
        value: { lovelace: 5_000_000n },
        label: "collateral",
      }),
    ],
    { payer: wallet },
  );
  await split.sign();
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

  const after = await builder().readPayer(wallet);
  if (after.utxos.length < 2 || !hasCollateral(after.utxos)) {
    throw new UserFacingError(
      "No pudimos preparar la wallet todavía. Esperá unos segundos y volvé a intentar.",
    );
  }
  onProgress?.("Wallet lista. Ahora se firma la operación…");
}

type DatumFields = {
  sender: string;
  recipient: string;
  total: number;
  start: number;
  end: number;
  withdrawn: number;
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

export function createStreamParts(
  input: { senderPkh: string; recipientPkh: string; totalLovelace: number; days: number },
  script: StreamScript = streamScript(),
  now = Date.now(),
  createFeeBps = config.createFeeBps,
): TxPart[] {
  if (
    !Number.isSafeInteger(input.totalLovelace) ||
    input.totalLovelace < MIN_STREAM_LOVELACE ||
    input.totalLovelace > MAX_STREAM_LOVELACE
  ) {
    throw new UserFacingError("El monto de la stream está fuera de rango.");
  }
  if (!Number.isInteger(input.days) || input.days < 1 || input.days > 365) {
    throw new UserFacingError("La duración de la stream está fuera de rango.");
  }

  const end = now + input.days * DAY_MS;
  const receipt = streamReceipt({
    sender: input.senderPkh,
    recipient: input.recipientPkh,
    total: input.totalLovelace,
    start: now,
    end,
  });
  const nftUnit = `${script.nftPolicyId}${receipt}`;
  const parts: TxPart[] = [
    output({
      address: script.address,
      value: assetValue(BigInt(input.totalLovelace), [
        { unit: nftUnit, quantity: "1" },
      ]),
      datum: {
        type: "inline",
        data: streamDatum({
          sender: input.senderPkh,
          recipient: input.recipientPkh,
          total: input.totalLovelace,
          start: now,
          end,
          withdrawn: 0,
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
  return builder().build(createStreamParts(input), { payer: wallet });
}

export function claimStreamParts(
  stream: ChainStream,
  script: StreamScript,
  settings: UTxO,
  recipientAddress: string,
  now: number,
): TxPart[] {
  const accrued = accruedAt(stream.total, stream.start, stream.end, now);
  const owed = accrued - stream.withdrawn;
  if (owed <= 0) throw new UserFacingError("Todavía no hay nada devengado para cobrar.");

  const remaining = lovelaceOf(stream.utxo) - owed;
  if (remaining < MIN_CONTINUATION) {
    throw new UserFacingError(
      "Queda menos del mínimo de ADA para continuar el stream. Conviene cobrar un poco antes de que termine.",
    );
  }
  if (owed < MIN_PAYOUT_LOVELACE) {
    throw new UserFacingError(
      "Todavía no hay suficiente devengado: el pago tiene que superar el mínimo de 1,50 ADA.",
    );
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
        }),
      },
      label: "next",
    }),
    referenceInput({ utxo: settings, label: "settings" }),
  ];
}

export async function claimStreamTx(
  wallet: TxWallet,
  stream: ChainStream,
  recipientAddress: string,
  options: StreamTxOptions = {},
): Promise<BuiltTx> {
  const script = options.script ?? streamScript();
  const settings = options.settingsUtxo ?? (await requireSettingsUtxo());
  await prepareWallet(wallet, "claim", options.onProgress);
  const parts = claimStreamParts(stream, script, settings, recipientAddress, slotAlignedNow());
  return builder().build(parts, { payer: wallet });
}

export function cancelStreamParts(
  stream: ChainStream,
  script: StreamScript,
  settings: UTxO,
  recipientAddress: string,
  now: number,
): TxPart[] {
  const accrued = accruedAt(stream.total, stream.start, stream.end, now);
  const owed = Math.max(accrued - stream.withdrawn, 0);
  const receipt = streamReceipt({
    sender: stream.sender,
    recipient: stream.recipient,
    total: stream.total,
    start: stream.start,
    end: stream.end,
  });
  const nftUnit = `${script.nftPolicyId}${receipt}`;
  const held = stream.utxo.output.amount.find((asset) => asset.unit === nftUnit)?.quantity ?? "0";
  if (held === "0") {
    throw new UserFacingError("Este stream no tiene el recibo NFT.");
  }

  const parts: TxPart[] = [
    validity({ from: now, until: now + VALIDITY_WINDOW_MS }),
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
    referenceInput({ utxo: settings, label: "settings" }),
  ];

  if (owed > 0) {
    parts.push(
      output({
        address: recipientAddress,
        value: { lovelace: BigInt(Math.max(owed, MIN_PAYOUT_LOVELACE)) },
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
  const settings = options.settingsUtxo ?? (await requireSettingsUtxo());
  await prepareWallet(wallet, "cancel", options.onProgress);
  const parts = cancelStreamParts(stream, script, settings, recipientAddress, slotAlignedNow());
  return builder().build(parts, { payer: wallet });
}

async function requireSettingsUtxo(): Promise<UTxO> {
  const { fetchSettingsUtxo } = await import("./chain");
  const utxo = await fetchSettingsUtxo();
  if (!utxo) {
    throw new UserFacingError(
      "No encontré el UTxO de Settings en preprod. Corré `just -f off-chain/Justfile settings-init` primero.",
    );
  }
  return utxo;
}

export const scriptInfo = (): StreamScript => streamScript(paramsFromEnv());
