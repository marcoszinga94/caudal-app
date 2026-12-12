import { BrowserWallet, MeshWallet, type TxWallet } from "@meshsdk/core";

import { canonicalize } from "./canonical";
import type { PassportEnvelope, PassportPayload, PassportSignature } from "./types";

// Firma del pasaporte con la wallet del trabajador. No se firma una
// transacción: `signData` produce una firma COSE (CIP-8) sobre el JSON
// canónico y no puede mover fondos.
//
// BrowserWallet (CIP-30) y MeshWallet (cuentas locales de prueba) exponen
// `signData` con el orden de argumentos invertido. El adaptador evita que la
// UI tenga que saber qué wallet está conectada.

type Cip30Signer = {
  signData: (address: string, payload: string) => Promise<PassportSignature>;
};

export async function signPassport(
  wallet: TxWallet,
  address: string,
  payload: PassportPayload,
): Promise<PassportEnvelope> {
  const data = canonicalize(payload);

  let signature: PassportSignature;
  if (wallet instanceof MeshWallet) {
    signature = await wallet.signData(data, address);
  } else if (wallet instanceof BrowserWallet) {
    signature = await wallet.signData(address, data);
  } else {
    const signer = wallet as unknown as Cip30Signer;
    if (typeof signer.signData !== "function") {
      throw new Error("This wallet does not support data signatures (CIP-30 signData)");
    }
    signature = await signer.signData(address, data);
  }

  return {
    payload,
    signature: { signature: signature.signature, key: signature.key },
  };
}
