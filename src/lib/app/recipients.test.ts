// @vitest-environment node
import { serializeAddress } from "@meshsdk/core-cst";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WORKER_ADDRESS, WORKER_PKH } from "../../test/fixtures";
import { config } from "../cardano/config";
import { recipientPaymentAddress, rememberRecipientAddress } from "./recipients";

const ONCHAIN = "addr_test1qzonchain0000000000000000000000000000000000000000000000000000000";

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
    location: { origin: "http://localhost:3000" },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("recipients", () => {
  it("prioriza la dirección guardada al crear el stream", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    rememberRecipientAddress(WORKER_PKH, WORKER_ADDRESS);

    await expect(recipientPaymentAddress(WORKER_PKH)).resolves.toBe(WORKER_ADDRESS);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("si no hay dirección guardada usa una que ya tenga fondos", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => [{ address: ONCHAIN }] })),
    );

    await expect(recipientPaymentAddress(WORKER_PKH)).resolves.toBe(ONCHAIN);
  });

  it("cae a la dirección de pago derivada del pkh", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => [] })),
    );
    const expected = serializeAddress({ pubKeyHash: WORKER_PKH }, config.networkId);

    await expect(recipientPaymentAddress(WORKER_PKH)).resolves.toBe(expected);
  });

  it("si el lookup falla igual devuelve una dirección válida", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    const expected = serializeAddress({ pubKeyHash: WORKER_PKH }, config.networkId);

    await expect(recipientPaymentAddress(WORKER_PKH)).resolves.toBe(expected);
  });
});
