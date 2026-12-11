import { deserializeAddress } from "@meshsdk/core";

// Configuración de la app contra preprod. Todo entra por variables PUBLIC_*
// (ver .env.example). Si falta algo, la app muestra el estado "sin configurar"
// en lugar de romper.

const env = import.meta.env as unknown as Record<string, string | undefined>;

const text = (key: string, fallback = ""): string =>
  (env[key] ?? fallback).trim();

// `Number("")` es 0 y `0 || fallback` perdería un cero válido: parseamos aparte.
const number = (key: string, fallback: number): number => {
  const value = Number(text(key, ""));
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

export const NETWORK = "preprod" as const;

// 1.000 bps = 10 %. Un valor mayor es casi seguro un error de configuración.
export const MAX_CREATE_FEE_BPS = 1_000;

export type ProviderKind = "blockfrost" | "koios" | "demeter";

const PROVIDERS: ProviderKind[] = ["blockfrost", "koios", "demeter"];
const rawProvider = text("PUBLIC_PROVIDER", "koios").toLowerCase();
const providerKind = PROVIDERS.includes(rawProvider as ProviderKind)
  ? (rawProvider as ProviderKind)
  : "koios";

export const config = {
  network: NETWORK,
  provider: providerKind,
  koiosToken: text("PUBLIC_KOIOS_TOKEN"),
  koiosUrl: text("PUBLIC_KOIOS_URL", "/api/koios"),
  settingsPolicyId: text("PUBLIC_SETTINGS_POLICY_ID"),
  settingsTokenName: text("PUBLIC_SETTINGS_TOKEN_NAME", "settings"),
  settingsAddress: text("PUBLIC_SETTINGS_ADDRESS"),
  treasuryAddress: text("PUBLIC_TREASURY_ADDRESS"),
  /** Comisión de la plataforma al abrir una stream, en puntos básicos. */
  createFeeBps: number("PUBLIC_CREATE_FEE_BPS", 75),
  adminAddresses: text("PUBLIC_ADMIN_ADDRESSES")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0),
};

/** El treasury como key hash, o "" si la dirección no es válida. */
export function treasuryPkh(): string {
  if (!config.treasuryAddress) return "";
  try {
    return deserializeAddress(config.treasuryAddress).pubKeyHash ?? "";
  } catch {
    return "";
  }
}

/** Qué falta para poder firmar y enviar transacciones reales. */
export function missingConfig(): string[] {
  const missing: string[] = [];
  // El cliente solo habla Koios. Blockfrost/Demeter exigen un proxy
  // server-side para no exponer la key en el bundle.
  if (config.provider !== "koios") {
    missing.push("PUBLIC_PROVIDER (solo koios en el cliente)");
  }
  if (config.createFeeBps > MAX_CREATE_FEE_BPS) {
    missing.push(`PUBLIC_CREATE_FEE_BPS (máximo ${MAX_CREATE_FEE_BPS} bps)`);
  }
  if (!config.settingsPolicyId) missing.push("PUBLIC_SETTINGS_POLICY_ID");
  if (!config.treasuryAddress) {
    missing.push("PUBLIC_TREASURY_ADDRESS");
  } else if (!treasuryPkh()) {
    missing.push("PUBLIC_TREASURY_ADDRESS (dirección inválida)");
  }
  return missing;
}

export const isChainReady = (): boolean => missingConfig().length === 0;
