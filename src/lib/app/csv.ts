import type { Locale } from "../../i18n";
import type { ProtocolEvent } from "../cardano/activity";
import { labelFor, type Aliases, type CompanySummary, type WorkerSummary } from "./admin";
import { toAda } from "./model";

type CsvValue = string | number | boolean | null | undefined;
type Column<T> = { header: string; value: (row: T) => CsvValue };

const escapeCell = (value: CsvValue): string => {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** CSV RFC 4180 con CRLF y cabecera. */
export function toCsv<T>(rows: readonly T[], columns: readonly Column<T>[]): string {
  const header = columns.map((column) => escapeCell(column.header)).join(",");
  const body = rows.map((row) =>
    columns.map((column) => escapeCell(column.value(row))).join(","),
  );
  return [header, ...body].join("\r\n") + "\r\n";
}

export function csvFilename(prefix: string, now = new Date()): string {
  return `caudal-${prefix}-${now.toISOString().slice(0, 10)}.csv`;
}

/** Descarga el CSV con BOM para que Excel respete los acentos. */
export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const ada = (lovelace: number): string => toAda(lovelace).toFixed(6);
const iso = (ms: number): string => (ms > 0 ? new Date(ms).toISOString() : "");

const HEADERS = {
  en: {
    company: "Company",
    worker: "Employee",
    pkh: "Payment key hash",
    companyPkh: "Company PKH",
    workerPkh: "Employee PKH",
    streams: "Streams",
    active: "Active",
    workers: "Employees",
    total: "Total ADA",
    withdrawn: "Claimed ADA",
    start: "Starts",
    end: "Ends",
    date: "Date",
    action: "Action",
    tx: "Transaction",
    remaining: "Remaining ADA",
    fee: "Fee ADA",
    actions: { create: "Create", claim: "Claim", cancel: "Cancel" },
  },
  es: {
    company: "Empresa",
    worker: "Trabajador",
    pkh: "Payment key hash",
    companyPkh: "PKH empresa",
    workerPkh: "PKH trabajador",
    streams: "Streams",
    active: "Activos",
    workers: "Trabajadores",
    total: "Total ADA",
    withdrawn: "Cobrado ADA",
    start: "Inicio",
    end: "Fin",
    date: "Fecha",
    action: "Acción",
    tx: "Transacción",
    remaining: "Restante ADA",
    fee: "Comisión ADA",
    actions: { create: "Apertura", claim: "Cobro", cancel: "Cierre" },
  },
} as const;

export function companiesCsv(
  companies: readonly CompanySummary[],
  aliases: Aliases,
  locale: Locale,
): string {
  const h = HEADERS[locale];
  return toCsv(companies, [
    { header: h.company, value: (row) => labelFor(row.pkh, aliases) },
    { header: h.pkh, value: (row) => row.pkh },
    { header: h.streams, value: (row) => row.streams },
    { header: h.active, value: (row) => row.active },
    { header: h.workers, value: (row) => row.workers },
    { header: h.total, value: (row) => ada(row.total) },
    { header: h.withdrawn, value: (row) => ada(row.withdrawn) },
    { header: h.start, value: (row) => iso(row.start) },
    { header: h.end, value: (row) => iso(row.end) },
  ]);
}

export function workersCsv(
  rows: readonly { company: CompanySummary; worker: WorkerSummary }[],
  aliases: Aliases,
  locale: Locale,
): string {
  const h = HEADERS[locale];
  return toCsv(rows, [
    { header: h.company, value: (row) => labelFor(row.company.pkh, aliases) },
    { header: h.companyPkh, value: (row) => row.company.pkh },
    { header: h.worker, value: (row) => labelFor(row.worker.pkh, aliases) },
    { header: h.workerPkh, value: (row) => row.worker.pkh },
    { header: h.streams, value: (row) => row.worker.streams },
    { header: h.active, value: (row) => row.worker.active },
    { header: h.total, value: (row) => ada(row.worker.total) },
    { header: h.withdrawn, value: (row) => ada(row.worker.withdrawn) },
    { header: h.end, value: (row) => iso(row.worker.end) },
  ]);
}

export function activityCsv(
  events: readonly ProtocolEvent[],
  aliases: Aliases,
  locale: Locale,
): string {
  const h = HEADERS[locale];
  return toCsv(events, [
    { header: h.date, value: (row) => iso(row.time) },
    { header: h.action, value: (row) => h.actions[row.action] },
    { header: h.tx, value: (row) => row.txHash },
    { header: h.company, value: (row) => (row.sender ? labelFor(row.sender, aliases) : "") },
    { header: h.companyPkh, value: (row) => row.sender },
    { header: h.worker, value: (row) => (row.recipient ? labelFor(row.recipient, aliases) : "") },
    { header: h.workerPkh, value: (row) => row.recipient },
    { header: h.total, value: (row) => ada(row.total) },
    { header: h.withdrawn, value: (row) => ada(row.withdrawn) },
    { header: h.remaining, value: (row) => ada(row.remaining) },
    { header: h.fee, value: (row) => ada(row.fee) },
  ]);
}
