import type { ViewStream } from "./model";

// Vista de administración: sin backend propio, las empresas y trabajadores se
// derivan de las streams que están en el script. Los nombres son alias locales
// del admin, guardados en localStorage.

export type CompanySummary = {
  pkh: string;
  streams: number;
  active: number;
  workers: number;
  total: number;
  withdrawn: number;
  start: number;
  end: number;
};

export type WorkerSummary = {
  pkh: string;
  streams: number;
  active: number;
  total: number;
  withdrawn: number;
  start: number;
  end: number;
};

export type ProtocolSummary = {
  companies: number;
  workers: number;
  active: number;
  total: number;
  withdrawn: number;
};

const groupBy = <T>(items: T[], key: (item: T) => string): Map<string, T[]> => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item);
    const group = groups.get(id);
    if (group) group.push(item);
    else groups.set(id, [item]);
  }
  return groups;
};

const totals = (list: ViewStream[]) => ({
  streams: list.length,
  active: list.filter((stream) => stream.status === "active").length,
  total: list.reduce((sum, stream) => sum + stream.total, 0),
  withdrawn: list.reduce((sum, stream) => sum + stream.withdrawn, 0),
  start: Math.min(...list.map((stream) => stream.start)),
  end: Math.max(...list.map((stream) => stream.end)),
});

/** Empresas (sender) con al menos una stream, ordenadas por volumen. */
export function summarizeCompanies(streams: ViewStream[]): CompanySummary[] {
  return [...groupBy(streams, (stream) => stream.sender).entries()]
    .map(([pkh, list]) => ({
      pkh,
      ...totals(list),
      workers: new Set(list.map((stream) => stream.recipient)).size,
    }))
    .sort((a, b) => b.total - a.total);
}

/** Trabajadores (recipient) de una empresa, ordenados por volumen. */
export function summarizeWorkers(streams: ViewStream[], sender: string): WorkerSummary[] {
  return [
    ...groupBy(
      streams.filter((stream) => stream.sender === sender),
      (stream) => stream.recipient,
    ).entries(),
  ]
    .map(([pkh, list]) => ({ pkh, ...totals(list) }))
    .sort((a, b) => b.total - a.total);
}

export function summarizeProtocol(streams: ViewStream[]): ProtocolSummary {
  return {
    companies: new Set(streams.map((stream) => stream.sender)).size,
    workers: new Set(streams.map((stream) => stream.recipient)).size,
    ...totals(streams),
  };
}

export function shortPkh(pkh: string): string {
  if (pkh.length <= 12) return pkh || "—";
  return `${pkh.slice(0, 8)}…${pkh.slice(-4)}`;
}

export const ALIAS_KEY = "caudal:aliases";

export type Aliases = Record<string, string>;

export function listAliases(): Aliases {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(ALIAS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  } catch {
    return {};
  }
}

/** Guarda (o borra, con label vacío) el alias de un PKH. */
export function saveAlias(pkh: string, label: string): Aliases {
  const aliases = listAliases();
  const clean = label.trim();
  if (clean) aliases[pkh] = clean;
  else delete aliases[pkh];
  if (typeof window !== "undefined") {
    window.localStorage.setItem(ALIAS_KEY, JSON.stringify(aliases));
  }
  return aliases;
}

export function labelFor(pkh: string, aliases: Aliases): string {
  return aliases[pkh]?.trim() || shortPkh(pkh);
}
