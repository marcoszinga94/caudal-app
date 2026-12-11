import {
  CachedFetcher,
  deserializeDatum,
  KoiosProvider,
  stringToHex,
  type IFetcher,
  type ISubmitter,
  type UTxO,
} from "@meshsdk/core";

import { config } from "./config";
import { streamReceipt } from "./receipt";

// Lectura de la cadena en la red configurada. Un solo provider por pestaña: Mesh cachea
// parámetros de protocolo y cost models dentro de la instancia.

export type ChainProvider = IFetcher & ISubmitter;

type AxiosLike = {
  defaults?: {
    headers?: Record<string, unknown> & { common?: Record<string, unknown> };
  };
};

/**
 * Koios público no necesita token, pero `KoiosProvider` con constructor de URL
 * manda siempre `Authorization: Bearer undefined` y el endpoint responde 403.
 * Esta subclase saca ese header; el resto del provider queda igual.
 */
class PublicKoiosProvider extends KoiosProvider {
  constructor(url: string) {
    super(url);
    const instance = (this as unknown as { _axiosInstance?: AxiosLike })._axiosInstance;
    const headers = instance?.defaults?.headers;
    if (headers) {
      delete headers.Authorization;
      if (headers.common) delete headers.common.Authorization;
    }
  }
}

let provider: ChainProvider | null = null;

/** URL misma-origen del proxy cuando `PUBLIC_KOIOS_URL` es relativa (p. ej. `/api/koios`). */
function koiosBaseUrl(): string {
  if (!config.koiosUrl.startsWith("/")) return config.koiosUrl;
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}${config.koiosUrl}`;
}

export function getProvider(): ChainProvider {
  if (provider) return provider;

  if (config.provider !== "koios") {
    // Una key de Blockfrost/Demeter en el navegador es pública. Para usarlas
    // hace falta un proxy server-side (ver docs/security-audit.md, S-01).
    throw new Error(
      "Este frontend solo soporta Koios. Blockfrost/Demeter requieren un proxy server-side.",
    );
  }

  // Koios público no necesita key. La URL es relativa para pasar por el proxy
  // del host y evitar CORS; `PublicKoiosProvider` saca el header Authorization
  // que Mesh agrega con `Bearer undefined`.
  provider = new PublicKoiosProvider(koiosBaseUrl());
  return provider;
}

/** Invalida los UTxOs cacheados del proveedor compartido (wallet y builder). */
export function clearProviderCache(): void {
  CachedFetcher.wrap(getProvider()).clear();
}

export type ChainStream = {
  utxo: UTxO;
  sender: string;
  recipient: string;
  /** Lovelace totales del stream. */
  total: number;
  start: number;
  end: number;
  withdrawn: number;
  /** UTxO semilla consumido al crear: identifica el recibo NFT. */
  seedTx: string;
  seedIndex: number;
};

type PlutusJson = {
  constructor?: number;
  fields?: PlutusJson[];
  bytes?: string;
  int?: number | bigint;
};

const asBytes = (value: PlutusJson | undefined): string => value?.bytes ?? "";
const asInt = (value: PlutusJson | undefined): number => Number(value?.int ?? 0);

export function decodeStream(utxo: UTxO, cbor: string): ChainStream {
  const json = deserializeDatum<PlutusJson>(cbor);
  const fields = json.fields ?? [];
  return {
    utxo,
    sender: asBytes(fields[0]),
    recipient: asBytes(fields[1]),
    total: asInt(fields[2]),
    start: asInt(fields[3]),
    end: asInt(fields[4]),
    withdrawn: asInt(fields[5]),
    seedTx: asBytes(fields[6]),
    seedIndex: asInt(fields[7]),
  };
}

/** Lovelace de un UTxO. */
export function lovelaceOf(utxo: UTxO): number {
  const ada = utxo.output.amount.find((asset) => asset.unit === "lovelace");
  return Number(ada?.quantity ?? 0);
}

/** Lo devengado en lovelace a la fecha `now`, con aritmética entera. */
export function accruedAt(total: number, start: number, end: number, now: number): number {
  if (end <= start) return total;
  const at = Math.min(Math.max(now, start), end);
  return Number((BigInt(total) * BigInt(at - start)) / BigInt(end - start));
}

/** Todos los streams del script, decodificados desde sus datums inline. */
export async function fetchStreams(address: string, nftPolicyId?: string): Promise<ChainStream[]> {
  const utxos = await getProvider().fetchAddressUTxOs(address);
  const streams: ChainStream[] = [];
  for (const utxo of utxos) {
    const raw = utxo.output.plutusData;
    if (!raw) continue;
    try {
      const stream = decodeStream(utxo, raw);
      if (nftPolicyId) {
        const unit = `${nftPolicyId}${streamReceipt(stream)}`;
        const hasReceipt = utxo.output.amount.some(
          (asset) => asset.unit === unit && BigInt(asset.quantity) >= 1n,
        );
        // Un UTxO con datum pero sin el NFT de recibo no es una stream válida:
        // puede ser polvo o un intento de spoofing del dashboard.
        if (!hasReceipt) continue;
      }
      streams.push(stream);
    } catch {
      // Un UTxO con datum ajeno no es un stream: se ignora.
    }
  }
  return streams;
}

/** El UTxO de Settings (NFT + datum inline), o undefined si no está en cadena. */
export async function fetchSettingsUtxo(): Promise<UTxO | undefined> {
  if (!config.settingsAddress || !config.settingsPolicyId) return undefined;
  const unit = config.settingsPolicyId + stringToHex(config.settingsTokenName);
  const utxos = await getProvider().fetchAddressUTxOs(config.settingsAddress, unit);
  return utxos.find((utxo) => utxo.output.plutusData !== undefined);
}

/** `pause_protocol` del Settings, o null si no se pudo leer. */
export async function fetchPaused(): Promise<boolean | null> {
  const utxo = await fetchSettingsUtxo();
  const raw = utxo?.output.plutusData;
  if (!raw) return null;
  try {
    const json = deserializeDatum<PlutusJson>(raw);
    const current = json.fields?.[0];
    const flag = current?.fields?.[0];
    const index = flag?.constructor;
    // Mesh devuelve los constructores como BigInt; aceptamos ambos por si
    // cambia entre versiones.
    if (typeof index === "number") return index === 1;
    if (typeof index === "bigint") return index === 1n;
    return null;
  } catch {
    return null;
  }
}
