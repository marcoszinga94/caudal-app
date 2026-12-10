import { deserializeAddress } from "@meshsdk/core";

// Configuración de la app contra preprod. Todo entra por variables PUBLIC_*
// (ver .env.example). Si falta algo, la app muestra el estado "sin configurar"
// en lugar de romper.

const env = import.meta.env as unknown as Record<string, string | undefined>;

const text = (key: string, fallback = ""): string =>
  (env[key] ?? fallback).trim();

export const NETWORK = "preprod" as const;

export type ProviderKind = "blockfrost" | "koios" | "demeter";

const PROVIDERS: ProviderKind[] = ["blockfrost", "koios", "demeter"];
const rawProvider = text("PUBLIC_PROVIDER", "koios").toLowerCase();
const providerKind = PROVIDERS.includes(rawProvider as ProviderKind)
  ? (rawProvider as ProviderKind)
  : "koios";

export const config = {
  network: NETWORK,
  provider: providerKind,
  blockfrostKey: text("PUBLIC_BLOCKFROST_PROJECT_ID"),
  demeterKey: text("PUBLIC_DEMETER_API_KEY"),
  koiosToken: text("PUBLIC_KOIOS_TOKEN"),
  koiosUrl: text("PUBLIC_KOIOS_URL", "https://preprod.koios.rest/api/v1"),
  settingsPolicyId: text("PUBLIC_SETTINGS_POLICY_ID"),
  settingsTokenName: text("PUBLIC_SETTINGS_TOKEN_NAME", "settings"),
  settingsAddress: text("PUBLIC_SETTINGS_ADDRESS"),
  treasuryAddress: text("PUBLIC_TREASURY_ADDRESS"),
  feeBps: Number(text("PUBLIC_FEE_BPS", "30")) || 30,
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
  if (config.provider === "blockfrost" && !config.blockfrostKey) {
    missing.push("PUBLIC_BLOCKFROST_PROJECT_ID");
  }
  if (config.provider === "demeter" && !config.demeterKey) {
    missing.push("PUBLIC_DEMETER_API_KEY");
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
