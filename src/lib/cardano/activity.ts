import {
  deserializeAddress,
  SLOT_CONFIG_NETWORK,
  slotToBeginUnixTime,
  type UTxO,
} from "@meshsdk/core";

import { treasuryPkh } from "./config";
import { decodeStream, getProvider, lovelaceOf } from "./chain";
import { streamReceipt } from "./receipt";

export type ActivityAction = "create" | "claim" | "cancel";

export type ProtocolEvent = {
  txHash: string;
  slot: number;
  time: number;
  action: ActivityAction;
  sender: string;
  recipient: string;
  total: number;
  /** Acumulado retirado según el datum de la continuación. */
  withdrawn: number;
  /** Lovelace que quedan en el script después de la transacción. */
  remaining: number;
  /** Lovelace pagados a tesorería en esta transacción. */
  fee: number;
};

export const ACTIVITY_PAGE = 25;
export const ACTIVITY_MAX = 100;

const pkhOf = (address: string): string => {
  try {
    return deserializeAddress(address).pubKeyHash ?? "";
  } catch {
    return "";
  }
};

const paidTo = (utxos: UTxO[], pkh: string): number => {
  if (!pkh) return 0;
  return utxos.reduce((sum, utxo) => (pkhOf(utxo.output.address) === pkh ? sum + lovelaceOf(utxo) : sum), 0);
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
  const events: ProtocolEvent[] = [];

  for (const tx of txs.slice(0, Math.min(limit, ACTIVITY_MAX))) {
    try {
      const utxos = await provider.fetchUTxOs(tx.hash);
      const slot = Number(tx.slot ?? 0);
      const time = slot > 0 ? slotToBeginUnixTime(slot, SLOT_CONFIG_NETWORK.preprod) : 0;
      const scriptOut = utxos.find((utxo) => utxo.output.address === scriptAddress);
      const datum = scriptOut?.output.plutusData;

      if (!scriptOut || !datum) {
        // Cancelación: el script no deja continuación. El datum vive en la
        // entrada gastada, que el provider no devuelve acá.
        events.push({
          txHash: tx.hash,
          slot,
          time,
          action: "cancel",
          sender: "",
          recipient: "",
          total: 0,
          withdrawn: 0,
          remaining: 0,
          fee: paidTo(utxos, treasury),
        });
        continue;
      }

      const stream = decodeStream(scriptOut, datum);
      if (nftPolicyId) {
        const unit = `${nftPolicyId}${streamReceipt(stream)}`;
        const hasReceipt = scriptOut.output.amount.some(
          (asset) => asset.unit === unit && BigInt(asset.quantity) >= 1n,
        );
        if (!hasReceipt) continue;
      }
      events.push({
        txHash: tx.hash,
        slot,
        time,
        action: stream.withdrawn === 0 ? "create" : "claim",
        sender: stream.sender,
        recipient: stream.recipient,
        total: stream.total,
        withdrawn: stream.withdrawn,
        remaining: lovelaceOf(scriptOut),
        fee: paidTo(utxos, treasury),
      });
    } catch {
      // Una tx ilegible no corta el resto del historial.
    }
  }

  return events;
}
