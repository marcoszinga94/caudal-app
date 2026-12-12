import { deserializeAddress, slotToBeginUnixTime, type UTxO } from "@meshsdk/core";

import { config, treasuryPkh } from "./config";
import { decodeStream, getProvider, lovelaceOf } from "./chain";
import { streamReceipt } from "./receipt";
import { mapWithConcurrency } from "../http/concurrency";
import { fetchWithRetry } from "../http/retry";

export type ActivityAction = "create" | "claim" | "cancel";

export type ProtocolEvent = {
  txHash: string;
  slot: number;
  time: number;
  action: ActivityAction;
  sender: string;
  recipient: string;
  total: number;
  /** Inicio y fin del stream (POSIX ms), copiados del datum. */
  start: number;
  end: number;
  /** Acumulado retirado según el datum de la continuación. */
  withdrawn: number;
  /** Lovelace que quedan en el script después de la transacción. */
  remaining: number;
  /** Lovelace pagados a tesorería en esta transacción. */
  fee: number;
  /** UTxO semilla del recibo: agrupa los eventos de una misma stream. */
  seedTx: string;
  seedIndex: number;
};

export const ACTIVITY_PAGE = 25;
export const ACTIVITY_MAX = 100;
/** Consultas simultáneas a Koios al reconstruir la actividad. */
export const ACTIVITY_CONCURRENCY = 4;

const pkhOf = (address: string): string => {
  try {
    return deserializeAddress(address).pubKeyHash ?? "";
  } catch {
    return "";
  }
};

type TxInputJson = {
  payment_addr?: { bech32?: string };
  value?: string | number;
  asset_list?: Array<{ policy_id: string; asset_name: string; quantity: string }>;
  inline_datum?: { bytes?: string } | null;
};

const koiosBase = (): string => {
  if (!config.koiosUrl.startsWith("/")) return config.koiosUrl;
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}${config.koiosUrl}`;
};

/** La entrada gastada de un cierre, para recuperar el datum del stream. */
const fetchSpentStream = async (
  txHash: string,
  nftPolicyId: string | null,
): Promise<ReturnType<typeof decodeStream> | null> => {
  try {
    const response = await fetchWithRetry(
      `${koiosBase()}/tx_utxos`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ _tx_hashes: [txHash] }),
      },
      { attempts: 3, maxDelayMs: 1_000 },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as Array<{ inputs?: TxInputJson[] }>;
    for (const input of data.flatMap((tx) => tx.inputs ?? [])) {
      const datum = input.inline_datum?.bytes;
      if (!datum) continue;
      const utxo: UTxO = {
        input: { txHash, outputIndex: 0 },
        output: {
          address: input.payment_addr?.bech32 ?? "",
          amount: [
            { unit: "lovelace", quantity: String(input.value ?? "0") },
            ...(input.asset_list ?? []).map((asset) => ({
              unit: `${asset.policy_id}${asset.asset_name}`,
              quantity: asset.quantity,
            })),
          ],
          plutusData: datum,
        },
      };
      try {
        const stream = decodeStream(utxo, datum);
        if (nftPolicyId) {
          const unit = `${nftPolicyId}${streamReceipt(stream)}`;
          const hasReceipt = utxo.output.amount.some(
            (asset) => asset.unit === unit && BigInt(asset.quantity) >= 1n,
          );
          if (!hasReceipt) continue;
        }
        return stream;
      } catch {
        // Input con datum ajeno: seguimos.
      }
    }
  } catch {
    // Sin el input, el cierre se muestra con los datos que haya.
  }
  return null;
};

const paidTo = (utxos: UTxO[], pkh: string): number => {
  if (!pkh) return 0;
  return utxos.reduce(
    (sum, utxo) => (pkhOf(utxo.output.address) === pkh ? sum + lovelaceOf(utxo) : sum),
    0,
  );
};

/**
 * Historial de transacciones que tocaron el script, leído de la cadena.
 * No hay backend: la fuente de verdad son las tx de la dirección del script.
 */
export async function fetchProtocolActivity(
  scriptAddress: string,
  nftPolicyId: string | null,
  limit = ACTIVITY_PAGE,
): Promise<ProtocolEvent[]> {
  const provider = getProvider();
  const treasury = treasuryPkh();
  const txs = await provider.fetchAddressTxs(scriptAddress, { order: "desc", maxPage: 1 });
  const selected = txs.slice(0, Math.min(limit, ACTIVITY_MAX));

  const events = await mapWithConcurrency(selected, ACTIVITY_CONCURRENCY, async (tx) => {
    try {
      const utxos = await provider.fetchUTxOs(tx.hash);
      const slot = Number(tx.slot ?? 0);
      const time = slot > 0 ? slotToBeginUnixTime(slot, config.slotConfig) : 0;
      const scriptOut = utxos.find((utxo) => utxo.output.address === scriptAddress);
      const datum = scriptOut?.output.plutusData;

      if (!scriptOut || !datum) {
        // Cancelación: el script no deja continuación. El datum vive en la
        // entrada gastada; la leemos de tx_utxos.
        const spent = await fetchSpentStream(tx.hash, nftPolicyId);
        return {
          txHash: tx.hash,
          slot,
          time,
          action: "cancel",
          sender: spent?.sender ?? "",
          recipient: spent?.recipient ?? "",
          total: spent?.total ?? 0,
          start: spent?.start ?? 0,
          end: spent?.end ?? 0,
          withdrawn: spent?.withdrawn ?? 0,
          remaining: 0,
          fee: paidTo(utxos, treasury),
          seedTx: spent?.seedTx ?? "",
          seedIndex: spent?.seedIndex ?? 0,
        } satisfies ProtocolEvent;
      }

      const stream = decodeStream(scriptOut, datum);
      if (nftPolicyId) {
        const unit = `${nftPolicyId}${streamReceipt(stream)}`;
        const hasReceipt = scriptOut.output.amount.some(
          (asset) => asset.unit === unit && BigInt(asset.quantity) >= 1n,
        );
        if (!hasReceipt) return null;
      }
      return {
        txHash: tx.hash,
        slot,
        time,
        action: stream.withdrawn === 0 ? "create" : "claim",
        sender: stream.sender,
        recipient: stream.recipient,
        total: stream.total,
        start: stream.start,
        end: stream.end,
        withdrawn: stream.withdrawn,
        remaining: lovelaceOf(scriptOut),
        fee: paidTo(utxos, treasury),
        seedTx: stream.seedTx,
        seedIndex: stream.seedIndex,
      } satisfies ProtocolEvent;
    } catch {
      // Una tx ilegible no corta el resto del historial.
      return null;
    }
  });

  return events.filter((event): event is ProtocolEvent => event !== null);
}
