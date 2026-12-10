import {
  mConStr0,
  mConStr1,
  output,
  referenceInput,
  spend,
  TxBuilder,
  type BuiltTx,
  type TxPart,
  type TxWallet,
  type UTxO,
} from "@meshsdk/core";

import { config, NETWORK } from "./config";
import { accruedAt, feeFor, lovelaceOf, type ChainStream } from "./chain";
import { getProvider } from "./chain";
import { MIN_PAYOUT_LOVELACE } from "../app/model";
import { paramsFromEnv, streamScript, type StreamScript } from "./scripts";

// Construcción de las transacciones del protocolo. Cada función devuelve un
// `BuiltTx` sin firmar: la UI llama `sign()` y `submit()` con la wallet CIP-30.
//
// El datum es `Constr 0 [sender, recipient, total, start, end, withdrawn]`
// (lovelace y POSIX ms), el mismo orden que `StreamDatum` en Aiken.

export const DAY_MS = 86_400_000;

const MIN_CONTINUATION = 1_500_000;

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

function builder(): TxBuilder {
  return new TxBuilder({ network: NETWORK, provider: getProvider() });
}

export async function createStreamTx(
  wallet: TxWallet,
  input: { senderPkh: string; recipientPkh: string; totalLovelace: number; days: number },
): Promise<BuiltTx> {
  const script = streamScript();
  const now = Date.now();
  const datum = streamDatum({
    sender: input.senderPkh,
    recipient: input.recipientPkh,
    total: input.totalLovelace,
    start: now,
    end: now + input.days * DAY_MS,
    withdrawn: 0,
  });

  return builder().build(
    [
      output({
        address: script.address,
        value: { lovelace: BigInt(input.totalLovelace) },
        datum: { type: "inline", data: datum },
        label: "stream",
      }),
    ],
    { payer: wallet },
  );
}

export async function claimStreamTx(
  wallet: TxWallet,
  stream: ChainStream,
  recipientAddress: string,
  script: StreamScript = streamScript(),
  settingsUtxo?: UTxO,
): Promise<BuiltTx> {
  const settings = settingsUtxo ?? (await requireSettingsUtxo());
  const now = Date.now();
  const accrued = accruedAt(stream.total, stream.start, stream.end, now);
  const owed = accrued - stream.withdrawn;
  if (owed <= 0) throw new Error("Todavía no hay nada devengado para cobrar.");

  const fee = feeFor(owed, config.feeBps);
  const toRecipient = owed - fee;
  const remaining = lovelaceOf(stream.utxo) - owed;
  if (remaining < MIN_CONTINUATION) {
    throw new Error(
      "Queda menos del mínimo de ADA para continuar el stream. Conviene cobrar un poco antes de que termine.",
    );
  }
  if (toRecipient < MIN_PAYOUT_LOVELACE) {
    throw new Error(
      "Todavía no hay suficiente devengado: el pago tiene que superar el mínimo de 1,50 ADA.",
    );
  }

  const parts: TxPart[] = [
    spend.plutus({
      utxo: stream.utxo,
      script: { code: script.code, version: "V3" },
      redeemer: { data: mConStr0([]) },
      label: "stream",
    }),
    output({ address: recipientAddress, value: { lovelace: BigInt(toRecipient) }, label: "pay" }),
    output({
      address: script.address,
      value: { lovelace: BigInt(remaining) },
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

  if (fee > 0) {
    parts.push(
      output({
        address: config.treasuryAddress,
        value: { lovelace: BigInt(Math.max(fee, MIN_PAYOUT_LOVELACE)) },
        label: "fee",
      }),
    );
  }

  return builder().build(parts, { payer: wallet });
}

export async function cancelStreamTx(
  wallet: TxWallet,
  stream: ChainStream,
  recipientAddress: string,
  script: StreamScript = streamScript(),
  settingsUtxo?: UTxO,
): Promise<BuiltTx> {
  const settings = settingsUtxo ?? (await requireSettingsUtxo());
  const now = Date.now();
  const accrued = accruedAt(stream.total, stream.start, stream.end, now);
  const owed = Math.max(accrued - stream.withdrawn, 0);
  const fee = feeFor(owed, config.feeBps);
  const toRecipient = owed - fee;

  const parts: TxPart[] = [
    spend.plutus({
      utxo: stream.utxo,
      script: { code: script.code, version: "V3" },
      redeemer: { data: mConStr1([]) },
      label: "stream",
    }),
    referenceInput({ utxo: settings, label: "settings" }),
  ];

  if (toRecipient > 0) {
    parts.push(
      output({
        address: recipientAddress,
        value: { lovelace: BigInt(Math.max(toRecipient, MIN_PAYOUT_LOVELACE)) },
        label: "pay",
      }),
    );
  }
  if (fee > 0) {
    parts.push(
      output({
        address: config.treasuryAddress,
        value: { lovelace: BigInt(Math.max(fee, MIN_PAYOUT_LOVELACE)) },
        label: "fee",
      }),
    );
  }

  return builder().build(parts, { payer: wallet });
}

async function requireSettingsUtxo(): Promise<UTxO> {
  const { fetchSettingsUtxo } = await import("./chain");
  const utxo = await fetchSettingsUtxo();
  if (!utxo) {
    throw new Error(
      "No encontré el UTxO de Settings en preprod. Corré `just -f off-chain/Justfile settings-init` primero.",
    );
  }
  return utxo;
}

export const scriptInfo = (): StreamScript => streamScript(paramsFromEnv());
