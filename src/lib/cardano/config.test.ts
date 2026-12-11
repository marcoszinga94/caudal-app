import { SLOT_CONFIG_NETWORK } from "@meshsdk/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TREASURY_PKH } from "../../test/fixtures";
import { config, isChainReady, missingConfig, treasuryPkh } from "./config";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("config", () => {
  it("con el env de prueba está lista para preprod", () => {
    expect(config.provider).toBe("koios");
    expect(config.createFeeBps).toBe(75);
    expect(missingConfig()).toEqual([]);
    expect(isChainReady()).toBe(true);
    expect(treasuryPkh()).toBe(TREASURY_PKH);
  });

  it("permite override de la comisión y acepta 0", async () => {
    vi.resetModules();
    vi.stubEnv("PUBLIC_CREATE_FEE_BPS", "0");
    const free = await import("./config");
    expect(free.config.createFeeBps).toBe(0);

    vi.resetModules();
    vi.stubEnv("PUBLIC_CREATE_FEE_BPS", "125");
    const paid = await import("./config");
    expect(paid.config.createFeeBps).toBe(125);

    vi.resetModules();
    vi.stubEnv("PUBLIC_CREATE_FEE_BPS", "no-es-numero");
    const fallback = await import("./config");
    expect(fallback.config.createFeeBps).toBe(75);
  });

  it("rechaza un fee fuera de rango", async () => {
    vi.resetModules();
    vi.stubEnv("PUBLIC_CREATE_FEE_BPS", "10000");
    const mod = await import("./config");
    expect(mod.missingConfig()).toContain("PUBLIC_CREATE_FEE_BPS (máximo 1000 bps)");
    expect(mod.isChainReady()).toBe(false);
  });

  it("detecta la tesorería vacía", async () => {
    vi.resetModules();
    vi.stubEnv("PUBLIC_TREASURY_ADDRESS", "");
    const mod = await import("./config");
    expect(mod.missingConfig()).toContain("PUBLIC_TREASURY_ADDRESS");
    expect(mod.isChainReady()).toBe(false);
  });

  it("detecta una tesorería inválida", async () => {
    vi.resetModules();
    vi.stubEnv("PUBLIC_TREASURY_ADDRESS", "no-es-una-direccion");
    const mod = await import("./config");
    expect(mod.missingConfig()).toContain("PUBLIC_TREASURY_ADDRESS (dirección inválida)");
  });

  it.each(["blockfrost", "demeter"])(
    "rechaza %s en el cliente (requiere proxy server-side)",
    async (provider) => {
      vi.resetModules();
      vi.stubEnv("PUBLIC_PROVIDER", provider);
      const mod = await import("./config");
      expect(mod.missingConfig()).toContain("PUBLIC_PROVIDER (solo koios en el cliente)");
      expect(mod.isChainReady()).toBe(false);
    },
  );

  it("parsea las direcciones admin separadas por coma", async () => {
    vi.resetModules();
    vi.stubEnv("PUBLIC_ADMIN_ADDRESSES", "addr_test1a, addr_test1b ,");
    const mod = await import("./config");
    expect(mod.config.adminAddresses).toEqual(["addr_test1a", "addr_test1b"]);
  });

  it("queda en preprod por defecto", () => {
    expect(config.network).toBe("preprod");
    expect(config.networkId).toBe(0);
    expect(config.slotConfig).toEqual(SLOT_CONFIG_NETWORK.preprod);
  });

  it("bloquea mainnet sin el flag explícito", async () => {
    vi.resetModules();
    vi.stubEnv("PUBLIC_NETWORK", "mainnet");
    const mod = await import("./config");
    expect(mod.config.network).toBe("preprod");
    expect(mod.missingConfig()).toContain("PUBLIC_MAINNET_ENABLED (mainnet bloqueada por defecto)");
  });

  it("rechaza una red desconocida", async () => {
    vi.resetModules();
    vi.stubEnv("PUBLIC_NETWORK", "preview");
    const mod = await import("./config");
    expect(mod.missingConfig()).toContain("PUBLIC_NETWORK (preprod|mainnet)");
  });

  it("activa mainnet con el flag y una tesorería de mainnet", async () => {
    vi.resetModules();
    vi.stubEnv("PUBLIC_NETWORK", "mainnet");
    vi.stubEnv("PUBLIC_MAINNET_ENABLED", "true");
    vi.stubEnv("PUBLIC_SETTINGS_ADDRESS", "");
    vi.stubEnv(
      "PUBLIC_TREASURY_ADDRESS",
      "addr1v8gyvm9kfkk0gv5esy42c89qdsqhjrvuv7vlxe6hjyfca2qpgwx8s",
    );
    const mod = await import("./config");
    expect(mod.config.network).toBe("mainnet");
    expect(mod.config.networkId).toBe(1);
    expect(mod.config.slotConfig).toEqual(SLOT_CONFIG_NETWORK.mainnet);
    expect(mod.missingConfig()).toEqual([]);
  });

  it("rechaza una tesorería de otra red", async () => {
    vi.resetModules();
    vi.stubEnv(
      "PUBLIC_TREASURY_ADDRESS",
      "addr1v8gyvm9kfkk0gv5esy42c89qdsqhjrvuv7vlxe6hjyfca2qpgwx8s",
    );
    const mod = await import("./config");
    expect(mod.missingConfig()).toContain("PUBLIC_TREASURY_ADDRESS (no es preprod)");
  });

  it("arma el deployment de Settings desde el env", async () => {
    vi.resetModules();
    vi.stubEnv("PUBLIC_SETTINGS_SEED_TX_HASH", "aa".repeat(32));
    vi.stubEnv("PUBLIC_SETTINGS_SEED_OUTPUT_INDEX", "2");
    vi.stubEnv("PUBLIC_SETTINGS_AUTH_KEY_HASH", "bb".repeat(28));
    vi.stubEnv("PUBLIC_SETTINGS_APPLY_DELAY", "1000");
    const mod = await import("./config");
    expect(mod.settingsDeployment()).toEqual({
      seedUtxo: { txHash: "aa".repeat(32), outputIndex: 2 },
      authKeyHash: "bb".repeat(28),
      applyDelay: 1_000,
    });
  });

  it("devuelve null si falta el deployment de Settings", async () => {
    vi.resetModules();
    vi.stubEnv("PUBLIC_SETTINGS_SEED_TX_HASH", "");
    vi.stubEnv("PUBLIC_SETTINGS_AUTH_KEY_HASH", "");
    const mod = await import("./config");
    expect(mod.settingsDeployment()).toBeNull();
  });
});
