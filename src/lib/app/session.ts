import { BrowserWallet, deserializeAddress } from "@meshsdk/core";

import { config } from "../cardano/config";
import { UserFacingError } from "./errors";

// Login sin backend: la identidad es la wallet CIP-30. Los permisos se derivan
// de la cadena y de la configuración, nunca de un formulario.
//
//   admin      → la dirección está en PUBLIC_ADMIN_ADDRESSES
//   empresa    → cualquier wallet puede abrir streams (crear es permissionless)
//   trabajador → la wallet es la destinataria de algún stream

export type Role = "admin" | "empresa" | "trabajador";

export type Session = {
  wallet: BrowserWallet;
  address: string;
  pkh: string;
  roles: Role[];
};

export type WalletOption = { name: string; icon?: string };

export function listWallets(): WalletOption[] {
  return BrowserWallet.getInstalledWallets().map((wallet) => ({
    name: wallet.name,
    icon: wallet.icon,
  }));
}

export async function connectWallet(name: string): Promise<Session> {
  const wallet = await BrowserWallet.enable(name);
  const networkId = await wallet.getNetworkId();
  if (networkId !== 0) {
    throw new UserFacingError("La wallet está en mainnet. Cambiala a Preprod y volvé a intentar.");
  }
  const address = await wallet.getChangeAddress();
  const { pubKeyHash, stakeCredentialHash } = deserializeAddress(address);
  if (!pubKeyHash) throw new UserFacingError("La wallet no expone una dirección de pago.");

  // Se compara por credenciales, no por dirección: las wallets HD rotan el
  // change address y la dirección completa cambia entre sesiones. El stake
  // hash es estable entre direcciones de la misma cuenta.
  const adminIds = config.adminAddresses.flatMap((value) => {
    try {
      const parsed = deserializeAddress(value);
      return [parsed.pubKeyHash, parsed.stakeCredentialHash].filter(
        (id): id is string => Boolean(id),
      );
    } catch {
      return [];
    }
  });
  const myIds = [pubKeyHash, stakeCredentialHash].filter(
    (id): id is string => Boolean(id),
  );

  const roles: Role[] = ["empresa"];
  if (adminIds.some((id) => myIds.includes(id))) roles.push("admin");

  return { wallet, address, pkh: pubKeyHash, roles };
}

/** Roles de la sesión, sumando trabajador si es destinataria de algún stream. */
export function rolesFor(session: Session, recipients: string[]): Role[] {
  const roles = new Set<Role>(session.roles);
  if (recipients.some((pkh) => pkh === session.pkh)) roles.add("trabajador");
  return [...roles];
}

export const shortAddress = (address: string): string =>
  address.length > 18 ? `${address.slice(0, 10)}…${address.slice(-6)}` : address;
