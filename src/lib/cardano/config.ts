import { deserializeAddress, SLOT_CONFIG_NETWORK } from "@meshsdk/core";

// Configuración de la app para preprod/mainnet. Todo entra por variables PUBLIC_*
// (ver .env.example). Si falta algo, la app muestra el estado "sin configurar"
// en lugar de romper.

const env = import.meta.env as unknown as Record<string, string | undefined>;

const text = (key: string, fallback = ""): string => (env[key] ?? fallback).trim();

// `Number("")` es 0 y `0 || fallback` perdería un cero válido: parseamos aparte.
const number = (key: string, fallback: number): number => {
  const value = Number(text(key, ""));
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

export type Network = "preprod" | "mainnet";

export type SettingsDeployment = {
  seedUtxo: { txHash: string; outputIndex: number };
  authKeyHash: string;
  applyDelay: number;
};

const requestedNetwork = text("PUBLIC_NETWORK", "preprod").toLowerCase();
const mainnetEnabled = text("PUBLIC_MAINNET_ENABLED", "false").toLowerCase() === "true";
const validNetwork = requestedNetwork === "preprod" || requestedNetwork === "mainnet";

// Mainnet queda bloqueada por defecto: hay que pedirla explícitamente.
export const NETWORK: Network =
  requestedNetwork === "mainnet" && mainnetEnabled ? "mainnet" : "preprod";
export const NETWORK_ID: 0 | 1 = NETWORK === "mainnet" ? 1 : 0;
export const SLOT_CONFIG = SLOT_CONFIG_NETWORK[NETWORK];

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
  networkId: NETWORK_ID,
  slotConfig: SLOT_CONFIG,
  provider: providerKind,
  koiosUrl: text("PUBLIC_KOIOS_URL", "/api/koios"),
  settingsPolicyId: text("PUBLIC_SETTINGS_POLICY_ID"),
  settingsTokenName: text("PUBLIC_SETTINGS_TOKEN_NAME", "settings"),
  settingsAddress: text("PUBLIC_SETTINGS_ADDRESS"),
  settingsSeedTxHash: text("PUBLIC_SETTINGS_SEED_TX_HASH"),
  settingsSeedOutputIndex: number("PUBLIC_SETTINGS_SEED_OUTPUT_INDEX", 0),
  settingsAuthKeyHash: text("PUBLIC_SETTINGS_AUTH_KEY_HASH"),
  settingsApplyDelay: number("PUBLIC_SETTINGS_APPLY_DELAY", 0),
  treasuryAddress: text("PUBLIC_TREASURY_ADDRESS"),
  /** Comisión de la plataforma al abrir una stream, en puntos básicos. */
  createFeeBps: number("PUBLIC_CREATE_FEE_BPS", 75),
  adminAddresses: text("PUBLIC_ADMIN_ADDRESSES")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0),
};

/** Parámetros del deployment de Settings (settings.json del CLI). */
export function settingsDeployment(): SettingsDeployment | null {
  if (!config.settingsSeedTxHash || !config.settingsAuthKeyHash) return null;
  return {
    seedUtxo: {
      txHash: config.settingsSeedTxHash,
      outputIndex: config.settingsSeedOutputIndex,
    },
    authKeyHash: config.settingsAuthKeyHash,
    applyDelay: config.settingsApplyDelay,
  };
}

/** Red de una dirección de pago/script por su prefijo bech32. */
function addressNetwork(address: string): Network | null {
  if (address.startsWith("addr1")) return "mainnet";
  if (address.startsWith("addr_test1")) return "preprod";
  return null;
}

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
  if (!validNetwork) {
    missing.push("PUBLIC_NETWORK (preprod|mainnet)");
  }
  if (requestedNetwork === "mainnet" && !mainnetEnabled) {
    missing.push("PUBLIC_MAINNET_ENABLED (mainnet bloqueada por defecto)");
  }
  if (config.createFeeBps > MAX_CREATE_FEE_BPS) {
    missing.push(`PUBLIC_CREATE_FEE_BPS (máximo ${MAX_CREATE_FEE_BPS} bps)`);
  }
  if (!config.settingsPolicyId) missing.push("PUBLIC_SETTINGS_POLICY_ID");
  if (!config.treasuryAddress) {
    missing.push("PUBLIC_TREASURY_ADDRESS");
  } else if (!treasuryPkh()) {
    missing.push("PUBLIC_TREASURY_ADDRESS (dirección inválida)");
  } else if (addressNetwork(config.treasuryAddress) !== config.network) {
    missing.push(`PUBLIC_TREASURY_ADDRESS (no es ${config.network})`);
  }
  if (config.settingsAddress && addressNetwork(config.settingsAddress) !== config.network) {
    missing.push(`PUBLIC_SETTINGS_ADDRESS (no es ${config.network})`);
  }
  return missing;
}

export const isChainReady = (): boolean => missingConfig().length === 0;
