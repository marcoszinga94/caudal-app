import { ACTIVITY_MAX, fetchProtocolActivity, type ProtocolEvent } from "./activity";
import { accruedAt, fetchStreams, type ChainStream } from "./chain";
import { streamReceipt } from "./receipt";
import type { PayrollHistory, PayrollStream } from "../passport/types";

// Reconstrucción del historial de nómina de un trabajador a partir de la
// cadena. Las streams activas salen del script; las cerradas, de la actividad
// (una cancelación o un cobro final no dejan continuación). El resultado es
// puro: el emisor y el verificador lo recalculan con la misma función.

const fallbackKey = (event: {
  sender: string;
  recipient: string;
  total: number;
  start: number;
  end: number;
}): string => `${event.sender}|${event.recipient}|${event.total}|${event.start}|${event.end}`;

const keyOf = (seedTx: string, seedIndex: number, fallback: string): string =>
  seedTx.length > 0 ? `${seedTx}#${seedIndex}` : fallback;

const receiptOf = (stream: {
  sender: string;
  recipient: string;
  total: number;
  start: number;
  end: number;
  seedTx: string;
  seedIndex: number;
}): string => (stream.seedTx.length > 0 ? streamReceipt(stream) : "");

/**
 * Construye las streams del trabajador a partir de las activas y de los
 * eventos del script. Una stream cerrada se valora a `event.time` (tiempo de
 * bloque): el contrato liquida `Cancel` al upper bound, así que el pasaporte
 * puede subestimar unos minutos de devengo; es el criterio conservador.
 */
export function buildPayrollHistory(
  active: readonly ChainStream[],
  events: readonly ProtocolEvent[],
  workerPkh: string,
  snapshotAt: number,
): PayrollHistory {
  const streams = new Map<string, PayrollStream>();
  const sources = new Set<string>();

  for (const stream of active) {
    if (stream.recipient !== workerPkh) continue;
    // Una stream que todavía no existía en la foto no forma parte del pasado.
    if (stream.start > snapshotAt) continue;

    const earned = accruedAt(stream.total, stream.start, stream.end, snapshotAt);
    const key = keyOf(
      stream.seedTx,
      stream.seedIndex,
      fallbackKey({ ...stream, recipient: workerPkh }),
    );
    streams.set(key, {
      key,
      receipt: receiptOf({ ...stream, recipient: workerPkh }),
      seedTx: stream.seedTx,
      seedIndex: stream.seedIndex,
      sender: stream.sender,
      recipient: stream.recipient,
      total: stream.total,
      start: stream.start,
      end: stream.end,
      withdrawn: Math.min(Math.max(stream.withdrawn, 0), earned),
      status: "active",
      closedAt: null,
      earned,
    });
    sources.add(stream.utxo.input.txHash);
  }

  const closed = events
    .filter(
      (event) =>
        event.action === "cancel" &&
        event.recipient === workerPkh &&
        event.time > 0 &&
        event.time <= snapshotAt &&
        event.total > 0 &&
        event.start < event.end,
    )
    .sort((a, b) => a.time - b.time);

  for (const event of closed) {
    const key = keyOf(event.seedTx, event.seedIndex, fallbackKey(event));
    // Si la stream sigue activa (o el índice todavía no reflejó el cierre),
    // gana el estado actual: no se cuenta dos veces.
    if (streams.has(key)) continue;

    const earned = accruedAt(event.total, event.start, event.end, event.time);
    streams.set(key, {
      key,
      receipt: receiptOf(event),
      seedTx: event.seedTx,
      seedIndex: event.seedIndex,
      sender: event.sender,
      recipient: event.recipient,
      total: event.total,
      start: event.start,
      end: event.end,
      // Al cerrar, todo lo devengado queda liquidado.
      withdrawn: earned,
      status: "closed",
      closedAt: event.time,
      earned,
    });
    sources.add(event.txHash);
  }

  return { streams: [...streams.values()], sources: [...sources].filter(Boolean) };
}

/** Lee la cadena y devuelve el historial del trabajador en la foto `snapshotAt`. */
export async function fetchPayrollHistory(
  scriptAddress: string,
  receiptPolicy: string,
  workerPkh: string,
  snapshotAt: number,
): Promise<PayrollHistory> {
  const [active, events] = await Promise.all([
    fetchStreams(scriptAddress, receiptPolicy),
    fetchProtocolActivity(scriptAddress, receiptPolicy, ACTIVITY_MAX),
  ]);
  return buildPayrollHistory(active, events, workerPkh, snapshotAt);
}
