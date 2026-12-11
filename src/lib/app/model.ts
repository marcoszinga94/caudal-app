import type { UTxO } from "@meshsdk/core";

import type { Locale } from "../../i18n";
import { defaultLocale, intlLocale } from "../../i18n";

// Modelo de la app: todo en lovelace (enteros) y con los key hashes visibles,
// para poder filtrar por rol sin adivinar.

export const LOVELACE = 1_000_000;
export const DAY_MS = 86_400_000;

// Límites de una stream: 10 ADA mínimo y 1.000 millones de ADA máximo,
// por debajo del límite de precisión de Number (2^53 lovelace).
export const MIN_STREAM_LOVELACE = 10_000_000;
export const MAX_STREAM_LOVELACE = 1_000_000_000_000_000;

// Colchón sobre el min-UTxO (~0,97 ADA) para los outputs de pago: por debajo
// de esto el ledger rechaza la salida y el cobro no se puede construir.
export const MIN_PAYOUT_LOVELACE = 1_500_000;

// La comisión de creación se paga en un output ADA-only: si no llega al
// min-UTxO, se condona en vez de construir una salida inválida.
export const MIN_TREASURY_OUTPUT = 1_500_000;

export type ViewStream = {
  id: string;
  sender: string;
  recipient: string;
  /** Lovelace totales. */
  total: number;
  start: number;
  end: number;
  /** Lovelace ya cobrados. */
  withdrawn: number;
  status: "active" | "cancelled";
  /** UTxO semilla consumido al crear: identifica el recibo NFT. */
  seedTx: string;
  seedIndex: number;
  utxo?: UTxO;
};

const adaFormats = new Map<string, Intl.NumberFormat>();

const adaFormat = (locale: Locale): Intl.NumberFormat => {
  const tag = intlLocale[locale];
  let formatter = adaFormats.get(tag);
  if (!formatter) {
    formatter = new Intl.NumberFormat(tag, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    adaFormats.set(tag, formatter);
  }
  return formatter;
};

export const toAda = (lovelace: number): number => lovelace / LOVELACE;
export const toLovelace = (ada: number): number => Math.round(ada * LOVELACE);

export const formatAda = (lovelace: number, locale: Locale = defaultLocale): string =>
  adaFormat(locale).format(toAda(lovelace));

export function progress(stream: ViewStream, now: number): number {
  const span = stream.end - stream.start;
  if (span <= 0) return 1;
  return Math.min(Math.max((now - stream.start) / span, 0), 1);
}

export function accruedLovelace(stream: ViewStream, now: number): number {
  const at = Math.min(Math.max(now, stream.start), stream.end);
  if (stream.end <= stream.start) return stream.total;
  return Number(
    (BigInt(stream.total) * BigInt(at - stream.start)) / BigInt(stream.end - stream.start),
  );
}

export function claimableLovelace(stream: ViewStream, now: number): number {
  if (stream.status !== "active") return 0;
  return Math.max(accruedLovelace(stream, now) - stream.withdrawn, 0);
}

export function feeLovelace(amount: number, feeBps: number): number {
  return Number((BigInt(amount) * BigInt(feeBps)) / 10_000n);
}

/** Comisión de creación, o 0 si el output no alcanza el min-UTxO. */
export function creationFeeLovelace(total: number, feeBps: number): number {
  const fee = feeLovelace(total, feeBps);
  return fee >= MIN_TREASURY_OUTPUT ? fee : 0;
}

export function formatDuration(ms: number, locale: Locale = defaultLocale): string {
  const safe = Math.max(ms, 0);
  const days = Math.floor(safe / DAY_MS);
  const hours = Math.floor((safe % DAY_MS) / 3_600_000);
  if (days > 0) return locale === "es" ? `${days} d ${hours} h` : `${days}d ${hours}h`;
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  return locale === "es" ? `${hours} h ${minutes} min` : `${hours}h ${minutes}m`;
}
