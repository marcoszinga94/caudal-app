import {
  PASSPORT_TYPE,
  PASSPORT_VERSION,
  type PassportMetrics,
  type PassportNetwork,
  type PassportPayload,
  type PassportStreamRecord,
  type PayrollStream,
} from "./types";

// Cálculo de métricas del pasaporte. Es puro: recibe streams ya reconstruidas
// y el instante de la foto. El emisor y el verificador usan la misma función,
// así que una diferencia solo puede venir de datos distintos, no de fórmulas.

export const DAY_MS = 86_400_000;
export const MAX_STREAMS = 50;
export const MAX_SOURCES = 50;

const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);

export function payrollMetrics(
  streams: readonly PayrollStream[],
  snapshotAt: number,
): PassportMetrics {
  const active = streams.filter((stream) => stream.status === "active");
  const closed = streams.filter((stream) => stream.status === "closed");

  const earnedLovelace = sum(streams.map((stream) => stream.earned));
  const settledLovelace =
    sum(closed.map((stream) => stream.earned)) +
    sum(active.map((stream) => Math.min(stream.withdrawn, stream.earned)));
  const claimableLovelace = Math.max(earnedLovelace - settledLovelace, 0);
  const contractedLovelace = sum(streams.map((stream) => stream.total));

  const senders = new Set(streams.map((stream) => stream.sender).filter(Boolean));
  const first = streams.length > 0 ? Math.min(...streams.map((stream) => stream.start)) : null;
  const last =
    streams.length > 0
      ? Math.max(
          ...streams.map((stream) =>
            stream.status === "active"
              ? Math.min(snapshotAt, stream.end)
              : (stream.closedAt ?? stream.end),
          ),
        )
      : null;

  const daysCovered =
    first !== null && last !== null ? Math.max(1, Math.round((last - first) / DAY_MS)) : 0;
  // Promedio mensual como tasa: no se "infla" a 30 días si el historial es más
  // corto. El verificador muestra `daysCovered` para que el número se lea bien.
  const averageMonthlyLovelace =
    daysCovered > 0 ? Math.round((earnedLovelace * 30) / daysCovered) : 0;

  return {
    earnedLovelace,
    settledLovelace,
    claimableLovelace,
    contractedLovelace,
    streams: streams.length,
    activeStreams: active.length,
    closedStreams: closed.length,
    employers: senders.size,
    firstPayroll: first !== null ? new Date(first).toISOString() : null,
    lastPayroll: last !== null ? new Date(last).toISOString() : null,
    daysCovered,
    averageMonthlyLovelace,
  };
}

const streamRecord = (stream: PayrollStream): PassportStreamRecord => ({
  receipt: stream.receipt,
  seedTx: stream.seedTx,
  seedIndex: stream.seedIndex,
  sender: stream.sender,
  total: stream.total,
  start: new Date(stream.start).toISOString(),
  end: new Date(stream.end).toISOString(),
  status: stream.status,
  closedAt: stream.closedAt !== null ? new Date(stream.closedAt).toISOString() : null,
  earnedLovelace: stream.earned,
  withdrawnLovelace: stream.withdrawn,
});

export type BuildPassportInput = {
  workerPkh: string;
  workerAddress: string;
  network: PassportNetwork;
  scriptAddress: string;
  receiptPolicy: string;
  snapshotAt: number;
  streams: readonly PayrollStream[];
  sources: readonly string[];
  /** Omite el detalle de streams y los empleadores. */
  privateMode?: boolean;
};

/**
 * Construye el payload que se firma. `snapshotAt` se serializa como ISO para
 * que el hash sea estable entre navegadores y husos horarios.
 */
export function buildPassportPayload(input: BuildPassportInput): PassportPayload {
  const metrics = payrollMetrics(input.streams, input.snapshotAt);
  const payload: PassportPayload = {
    type: PASSPORT_TYPE,
    version: PASSPORT_VERSION,
    network: input.network,
    worker: { pkh: input.workerPkh, address: input.workerAddress },
    protocol: {
      scriptAddress: input.scriptAddress,
      receiptPolicy: input.receiptPolicy,
    },
    snapshotAt: new Date(input.snapshotAt).toISOString(),
    metrics,
    sources: [...new Set(input.sources)]
      .filter((source) => source.length > 0)
      .sort()
      .slice(0, MAX_SOURCES),
  };

  if (!input.privateMode) {
    payload.streams = [...input.streams]
      .sort((a, b) => b.start - a.start)
      .slice(0, MAX_STREAMS)
      .map(streamRecord);
    payload.senders = [...new Set(input.streams.map((stream) => stream.sender).filter(Boolean))]
      .sort()
      .slice(0, MAX_STREAMS);
  }

  return payload;
}
