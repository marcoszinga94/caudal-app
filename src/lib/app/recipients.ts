import { serializeAddress } from "@meshsdk/core-cst";

import { config } from "../cardano/config";
import { fetchWithRetry } from "../http/retry";

// El datum del stream guarda solo el payment key hash del trabajador. Para
// pagarle hay que resolver una dirección completa: la que se cargó al crear el
// stream, una que ya tenga fondos en la cadena, o una dirección de pago
// (enterprise) derivada del pkh como último recurso.

const STORAGE_PREFIX = "caudal:recipient:";

export function rememberRecipientAddress(pkh: string, address: string): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${pkh}`, address);
  } catch {
    // Modo privado o storage bloqueado: seguimos sin la caché.
  }
}

function storedRecipientAddress(pkh: string): string | null {
  try {
    return window.localStorage.getItem(`${STORAGE_PREFIX}${pkh}`);
  } catch {
    return null;
  }
}

/** Dirección de pago (sin stake key) derivada del pkh; siempre válida. */
function paymentAddress(pkh: string): string {
  return serializeAddress({ pubKeyHash: pkh }, config.networkId);
}

/** Primera dirección con UTxOs de ese payment credential, si existe. */
async function onChainAddress(pkh: string): Promise<string | null> {
  try {
    const base = config.koiosUrl.startsWith("/")
      ? `${window.location.origin}${config.koiosUrl}`
      : config.koiosUrl;
    const response = await fetchWithRetry(
      `${base}/credential_utxos`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ _payment_credentials: [pkh] }),
      },
      { attempts: 2, maxDelayMs: 800 },
    );
    if (!response.ok) return null;
    const utxos = (await response.json()) as Array<{ address?: string }>;
    return utxos.find((utxo) => utxo.address)?.address ?? null;
  } catch {
    return null;
  }
}

export async function recipientPaymentAddress(pkh: string): Promise<string> {
  return storedRecipientAddress(pkh) ?? (await onChainAddress(pkh)) ?? paymentAddress(pkh);
}
