import { afterEach, describe, expect, it, vi } from "vitest";

import { WORKER_ADDRESS, WORKER_PKH } from "../../test/fixtures";
import {
  listLocalAccounts,
  preferredRole,
  rememberRole,
  removeLocalAccount,
  rolesFor,
  saveLocalAccount,
  shortAddress,
  updateLocalAccount,
  type LocalAccount,
  type Role,
  type Session,
} from "./session";

const MNEMONIC =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const session = (roles: Role[] = ["empresa"], pkh = WORKER_PKH): Session => ({
  wallet: {} as never,
  address: WORKER_ADDRESS,
  pkh,
  roles,
});

describe("roles", () => {
  it("un trabajador pierde el rol de empresa", () => {
    expect(rolesFor(session(), [WORKER_PKH])).toEqual(["trabajador"]);
  });

  it("sin streams a su nombre mantiene empresa", () => {
    expect(rolesFor(session(), [])).toEqual(["empresa"]);
  });

  it("el admin es exclusivo", () => {
    expect(rolesFor(session(["admin"]), [])).toEqual(["admin"]);
    expect(rolesFor(session(["admin"]), [WORKER_PKH])).toEqual(["admin"]);
    expect(rolesFor(session(["empresa", "admin"]), [])).toEqual(["admin"]);
  });

  it("recuerda el rol elegido por wallet y no persiste admin", () => {
    expect(preferredRole(WORKER_PKH)).toBeNull();

    rememberRole(WORKER_PKH, "trabajador");
    expect(preferredRole(WORKER_PKH)).toBe("trabajador");

    rememberRole(WORKER_PKH, "admin");
    expect(preferredRole(WORKER_PKH)).toBe("trabajador");
  });

  it("acorta direcciones largas y deja las cortas", () => {
    expect(shortAddress(WORKER_ADDRESS)).toMatch(/^addr_test1…/);
    expect(shortAddress("addr_test1corta")).toBe("addr_test1corta");
  });
});

describe("cuentas locales", () => {
  it("guarda, lista, edita y borra", () => {
    const saved = saveLocalAccount("Admin", MNEMONIC);
    expect(saved).toHaveLength(1);
    expect(saved[0].label).toBe("Admin");
    expect(listLocalAccounts()).toHaveLength(1);

    const id = saved[0].id;
    const edited = updateLocalAccount(id, "Trabajador", MNEMONIC);
    expect(edited[0].label).toBe("Trabajador");
    expect(listLocalAccounts()[0].label).toBe("Trabajador");

    expect(removeLocalAccount(id)).toEqual([]);
    expect(listLocalAccounts()).toEqual([]);
  });

  it("rechaza frases con menos de 12 palabras", () => {
    expect(() => saveLocalAccount("Corta", "abandon abandon abandon")).toThrow("seedTooShort");
  });

  it("lee las cuentas efímeras de la pestaña", () => {
    const ephemeral: LocalAccount = { id: "ephemeral", label: "Vieja", words: MNEMONIC };
    window.sessionStorage.setItem("caudal:test-accounts", JSON.stringify([ephemeral]));

    expect(listLocalAccounts()).toEqual([ephemeral]);
    expect(window.localStorage.getItem("caudal:test-accounts")).toBeNull();
  });

  it("solo persiste en sessionStorage y limpia seeds viejas de localStorage", () => {
    window.localStorage.setItem(
      "caudal:test-accounts",
      JSON.stringify([{ id: "old", label: "Vieja", words: MNEMONIC }]),
    );

    saveLocalAccount("Efímera", MNEMONIC);
    expect(window.sessionStorage.getItem("caudal:test-accounts")).toContain("Efímera");
    expect(window.localStorage.getItem("caudal:test-accounts")).toBeNull();
    expect(listLocalAccounts()).toHaveLength(1);
  });

  it("actualiza la cuenta en sessionStorage sin tocar localStorage", () => {
    const [account] = saveLocalAccount("Efímera", MNEMONIC);
    updateLocalAccount(account.id, "Persistente", MNEMONIC);

    expect(window.localStorage.getItem("caudal:test-accounts")).toBeNull();
    expect(window.sessionStorage.getItem("caudal:test-accounts")).toContain("Persistente");
    expect(listLocalAccounts()[0].label).toBe("Persistente");
  });

  it("bloquea las cuentas de prueba en mainnet", async () => {
    vi.resetModules();
    vi.stubEnv("PUBLIC_NETWORK", "mainnet");
    vi.stubEnv("PUBLIC_MAINNET_ENABLED", "true");
    const mod = await import("./session");

    await expect(mod.connectLocalAccount({ id: "x", label: "x", words: MNEMONIC })).rejects.toThrow(
      "localAccountsMainnet",
    );
  });
});
