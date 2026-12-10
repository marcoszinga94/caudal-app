import { BrowserWallet, deserializeAddress, MeshWallet, type TxWallet } from "@meshsdk/core";

import { config } from "../cardano/config";
import { getProvider } from "../cardano/chain";
import { UserFacingError } from "./errors";

// Login sin backend: la identidad es la wallet CIP-30. Los permisos se derivan
// de la cadena y de la configuración, nunca de un formulario.
//
//   admin      → la dirección está en PUBLIC_ADMIN_ADDRESSES
//   empresa    → cualquier wallet puede abrir streams (crear es permissionless),
//                salvo que además sea trabajadora: ahí manda trabajador
//   trabajador → la wallet es la destinataria de algún stream
//
// Además de CIP-30 se pueden cargar cuentas de prueba por frase semilla para
// alternar roles rápido. Quedan en `localStorage` de este navegador, en texto
// plano, y están pensadas exclusivamente para preprod.

export type Role = "admin" | "empresa" | "trabajador";

export type Session = {
  wallet: TxWallet;
  address: string;
  pkh: string;
  roles: Role[];
};

export type WalletOption = { name: string; icon?: string };

export type LocalAccount = { id: string; label: string; words: string };

const LOCAL_ACCOUNTS_KEY = "caudal:test-accounts";

export function listWallets(): WalletOption[] {
  return BrowserWallet.getInstalledWallets().map((wallet) => ({
    name: wallet.name,
    icon: wallet.icon,
  }));
}

function adminIds(): string[] {
  return config.adminAddresses.flatMap((value) => {
    try {
      const parsed = deserializeAddress(value);
      return [parsed.pubKeyHash, parsed.stakeCredentialHash].filter(
        (id): id is string => Boolean(id),
      );
    } catch {
      return [];
    }
  });
}

function rolesForPkh(pkh: string, stakeCredentialHash?: string): Role[] {
  const roles: Role[] = ["empresa"];
  const mine = [pkh, stakeCredentialHash].filter((id): id is string => Boolean(id));
  if (adminIds().some((id) => mine.includes(id))) roles.push("admin");
  return roles;
}

function sessionFor(wallet: TxWallet, address: string): Session {
  const { pubKeyHash, stakeCredentialHash } = deserializeAddress(address);
  if (!pubKeyHash) throw new UserFacingError("La cuenta no expone una dirección de pago.");
  return {
    wallet,
    address,
    pkh: pubKeyHash,
    roles: rolesForPkh(pubKeyHash, stakeCredentialHash),
  };
}

export async function connectWallet(name: string): Promise<Session> {
  const wallet = await BrowserWallet.enable(name);
  const networkId = await wallet.getNetworkId();
  if (networkId !== 0) {
    throw new UserFacingError("La wallet está en mainnet. Cambiala a Preprod y volvé a intentar.");
  }
  const address = await wallet.getChangeAddress();
  return sessionFor(wallet, address);
}

/**
 * Roles de la sesión. Si la wallet es destinataria de algún stream es
 * trabajadora y pierde empresa en la UI: no ve el panel para abrir streams.
 */
export function rolesFor(session: Session, recipients: string[]): Role[] {
  const roles = new Set<Role>(session.roles);
  if (recipients.some((pkh) => pkh === session.pkh)) {
    roles.delete("empresa");
    roles.add("trabajador");
  }
  return [...roles];
}

// ---------------------------- CUENTAS DE PRUEBA -------------------------------

function accountWords(mnemonic: string): string[] {
  const words = mnemonic.trim().split(/\s+/).filter(Boolean);
  if (words.length < 12) {
    throw new UserFacingError("La frase semilla tiene que tener al menos 12 palabras.");
  }
  return words;
}

/** Migra las cuentas que la versión anterior guardaba por pestaña. */
function migrateLegacyAccounts(): void {
  try {
    const legacy = window.sessionStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (legacy && !window.localStorage.getItem(LOCAL_ACCOUNTS_KEY)) {
      window.localStorage.setItem(LOCAL_ACCOUNTS_KEY, legacy);
    }
    window.sessionStorage.removeItem(LOCAL_ACCOUNTS_KEY);
  } catch {
    // Sin storage disponible no hay nada que migrar.
  }
}

export function listLocalAccounts(): LocalAccount[] {
  migrateLegacyAccounts();
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalAccount[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item?.id && item?.label && item?.words);
  } catch {
    return [];
  }
}

function persistLocalAccounts(accounts: LocalAccount[]): void {
  try {
    window.localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Storage bloqueado: los cambios valen solo durante la sesión.
  }
}

export function saveLocalAccount(label: string, mnemonic: string): LocalAccount[] {
  const words = accountWords(mnemonic);
  const account: LocalAccount = {
    id:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `acc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label: label.trim() || `Cuenta ${words.length} palabras`,
    words: words.join(" "),
  };
  const next = [...listLocalAccounts(), account];
  persistLocalAccounts(next);
  return next;
}

export function updateLocalAccount(id: string, label: string, mnemonic: string): LocalAccount[] {
  const words = accountWords(mnemonic);
  const next = listLocalAccounts().map((account) =>
    account.id === id
      ? {
          ...account,
          label: label.trim() || account.label,
          words: words.join(" "),
        }
      : account,
  );
  persistLocalAccounts(next);
  return next;
}

export function removeLocalAccount(id: string): LocalAccount[] {
  const next = listLocalAccounts().filter((account) => account.id !== id);
  persistLocalAccounts(next);
  return next;
}

export async function connectLocalAccount(account: LocalAccount): Promise<Session> {
  const wallet = new MeshWallet({
    networkId: 0,
    fetcher: getProvider(),
    submitter: getProvider(),
    key: { type: "mnemonic", words: account.words.split(" ") },
  });
  try {
    await wallet.init();
  } catch {
    throw new UserFacingError("La frase semilla de esa cuenta no es válida.");
  }
  const address = await wallet.getChangeAddress();
  return sessionFor(wallet, address);
}

export const shortAddress = (address: string): string =>
  address.length > 18 ? `${address.slice(0, 10)}…${address.slice(-6)}` : address;
