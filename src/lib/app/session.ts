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
// plano, pensadas exclusivamente para preprod y bloqueadas en mainnet.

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
const ROLE_PREFERENCE_PREFIX = "caudal:role:";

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
      return [parsed.pubKeyHash, parsed.stakeCredentialHash].filter((id): id is string =>
        Boolean(id),
      );
    } catch {
      return [];
    }
  });
}

function rolesForPkh(pkh: string, stakeCredentialHash?: string): Role[] {
  const mine = [pkh, stakeCredentialHash].filter((id): id is string => Boolean(id));
  // El admin es un rol exclusivo: no se mezcla con empresa/trabajador.
  return adminIds().some((id) => mine.includes(id)) ? ["admin"] : ["empresa"];
}

function sessionFor(wallet: TxWallet, address: string): Session {
  const { pubKeyHash, stakeCredentialHash } = deserializeAddress(address);
  if (!pubKeyHash) throw new UserFacingError("accountNoAddress");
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
  if (networkId !== config.networkId) {
    throw new UserFacingError("walletWrongNetwork", {
      network: config.network === "mainnet" ? "Mainnet" : "Preprod",
    });
  }
  const address = await wallet.getChangeAddress();
  return sessionFor(wallet, address);
}

/**
 * Roles de la sesión. El admin es exclusivo. Si la wallet no es admin y es
 * destinataria de algún stream, es trabajadora y pierde empresa en la UI.
 */
export function rolesFor(session: Session, recipients: string[]): Role[] {
  if (session.roles.includes("admin")) return ["admin"];
  const roles = new Set<Role>(session.roles);
  if (recipients.some((pkh) => pkh === session.pkh)) {
    roles.delete("empresa");
    roles.add("trabajador");
  }
  return [...roles];
}

// Rol elegido a mano por la wallet. Sin evidencia on-chain (no hay streams o
// la cadena no responde) la app no puede adivinar si la wallet es trabajadora;
// la preferencia permite abrir ese panel igual y se recuerda entre sesiones.
export function preferredRole(pkh: string): Role | null {
  try {
    const value = window.localStorage.getItem(`${ROLE_PREFERENCE_PREFIX}${pkh}`);
    return value === "empresa" || value === "trabajador" ? value : null;
  } catch {
    return null;
  }
}

export function rememberRole(pkh: string, role: Role): void {
  if (role === "admin") return;
  try {
    window.localStorage.setItem(`${ROLE_PREFERENCE_PREFIX}${pkh}`, role);
  } catch {
    // Storage bloqueado: la preferencia vale solo durante la sesión.
  }
}

// ---------------------------- CUENTAS DE PRUEBA -------------------------------
// Por defecto viven en sessionStorage: al cerrar la pestaña desaparecen. El
// usuario puede pedir explícitamente que se recuerden en localStorage, con el
// riesgo de que queden en texto plano en el navegador.

function accountWords(mnemonic: string): string[] {
  const words = mnemonic.trim().split(/\s+/).filter(Boolean);
  if (words.length < 12) {
    throw new UserFacingError("seedTooShort");
  }
  return words;
}

type StoreKind = "localStorage" | "sessionStorage";

const isAccount = (value: unknown): value is LocalAccount => {
  if (!value || typeof value !== "object") return false;
  const account = value as Record<string, unknown>;
  return (
    typeof account.id === "string" &&
    typeof account.label === "string" &&
    typeof account.words === "string"
  );
};

const readAccounts = (storage: Storage): LocalAccount[] => {
  try {
    const raw = storage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isAccount);
  } catch {
    return [];
  }
};

const readStore = (kind: StoreKind): LocalAccount[] => {
  try {
    return readAccounts(window[kind]);
  } catch {
    return [];
  }
};

const writeStore = (kind: StoreKind, accounts: LocalAccount[]): void => {
  try {
    if (accounts.length === 0) {
      window[kind].removeItem(LOCAL_ACCOUNTS_KEY);
      return;
    }
    window[kind].setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Storage bloqueado: los cambios valen solo durante la sesión.
  }
};

const withoutId = (accounts: LocalAccount[], id: string): LocalAccount[] =>
  accounts.filter((account) => account.id !== id);

export function listLocalAccounts(): LocalAccount[] {
  const merged = new Map<string, LocalAccount>();
  for (const account of readStore("localStorage")) merged.set(account.id, account);
  for (const account of readStore("sessionStorage")) merged.set(account.id, account);
  return [...merged.values()];
}

export function saveLocalAccount(
  label: string,
  mnemonic: string,
  remember = false,
): LocalAccount[] {
  const words = accountWords(mnemonic);
  const account: LocalAccount = {
    id:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `acc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label: label.trim() || `Cuenta ${words.length} palabras`,
    words: words.join(" "),
  };
  const kind: StoreKind = remember ? "localStorage" : "sessionStorage";
  writeStore(kind, [...withoutId(readStore(kind), account.id), account]);
  return listLocalAccounts();
}

export function updateLocalAccount(
  id: string,
  label: string,
  mnemonic: string,
  remember = false,
): LocalAccount[] {
  const words = accountWords(mnemonic);
  const current = listLocalAccounts().find((account) => account.id === id);
  const account: LocalAccount = {
    id,
    label: label.trim() || current?.label || `Cuenta ${words.length} palabras`,
    words: words.join(" "),
  };
  writeStore("localStorage", withoutId(readStore("localStorage"), id));
  writeStore("sessionStorage", withoutId(readStore("sessionStorage"), id));
  const kind: StoreKind = remember ? "localStorage" : "sessionStorage";
  writeStore(kind, [...readStore(kind), account]);
  return listLocalAccounts();
}

export function removeLocalAccount(id: string): LocalAccount[] {
  writeStore("localStorage", withoutId(readStore("localStorage"), id));
  writeStore("sessionStorage", withoutId(readStore("sessionStorage"), id));
  return listLocalAccounts();
}

export async function connectLocalAccount(account: LocalAccount): Promise<Session> {
  if (config.network === "mainnet") {
    throw new UserFacingError("localAccountsMainnet");
  }
  const wallet = new MeshWallet({
    networkId: config.networkId,
    fetcher: getProvider(),
    submitter: getProvider(),
    key: { type: "mnemonic", words: account.words.split(" ") },
  });
  try {
    await wallet.init();
  } catch {
    throw new UserFacingError("seedInvalid");
  }
  const address = await wallet.getChangeAddress();
  return sessionFor(wallet, address);
}

export const shortAddress = (address: string): string =>
  address.length > 18 ? `${address.slice(0, 10)}…${address.slice(-6)}` : address;
