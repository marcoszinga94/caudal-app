// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createKoiosHandlers, koiosBaseUrlForNetwork } from "./koiosProxy";

const request = (path: string, init: RequestInit = {}): Request =>
  new Request(`https://caudal.test/api/koios/${path}`, {
    headers: { "x-forwarded-for": "203.0.113.7", ...(init.headers ?? {}) },
    ...init,
  });

const ok = (body = "[]") =>
  new Response(body, {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("proxy de Koios", () => {
  it("elige el upstream según la red", () => {
    expect(koiosBaseUrlForNetwork("preprod")).toBe(
      "https://preprod.koios.rest/api/v1",
    );
    expect(koiosBaseUrlForNetwork("mainnet")).toBe(
      "https://api.koios.rest/api/v1",
    );
  });

  it("reenvía GET con query y descarta el catch-all de Vercel", async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      ok('[{"tip":1}]'),
    );
    const handlers = createKoiosHandlers({
      baseUrl: "https://koios.test/api/v1/",
      fetchImpl,
    });
    const url = new URL("https://caudal.test/api/koios/tip");
    url.searchParams.set("...path", "tip");
    url.searchParams.set("limit", "2");

    const response = await handlers.GET(
      new Request(url, { headers: { "x-forwarded-for": "203.0.113.7" } }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([{ tip: 1 }]);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://koios.test/api/v1/tip?limit=2",
      expect.objectContaining({ method: "GET" }),
    );
    expect(response.headers.get("x-ratelimit-limit")).toBe("120");
    expect(response.headers.get("cache-control")).toBe(
      "public, s-maxage=1, stale-while-revalidate=5",
    );
  });

  it("reenvía POST con content-type y cuerpo binario", async () => {
    const fetchImpl = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) => ok("submitted"),
    );
    const handlers = createKoiosHandlers({ fetchImpl });
    const body = new Uint8Array([0x84, 0xa1, 0x01, 0x02]);

    const response = await handlers.POST(
      request("submittx", {
        method: "POST",
        body,
        headers: { "content-type": "application/cbor" },
      }),
    );

    expect(response.status).toBe(200);
    const [, init] = fetchImpl.mock.calls[0];
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>)["content-type"]).toBe(
      "application/cbor",
    );
    expect(new Uint8Array(init?.body as ArrayBuffer)).toEqual(body);
  });

  it("bloquea con 429 y retry-after al superar el límite", async () => {
    const handlers = createKoiosHandlers({
      fetchImpl: vi.fn(async () => ok()),
      limit: 1,
      windowMs: 60_000,
      now: () => 1_000,
    });

    expect((await handlers.GET(request("tip"))).status).toBe(200);

    const blocked = await handlers.GET(request("tip"));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("60");
    expect(blocked.headers.get("x-ratelimit-remaining")).toBe("0");
    expect(await blocked.json()).toEqual({ error: "rate_limited" });
  });

  it("aplica un límite de ráfaga independiente del minuto", async () => {
    const handlers = createKoiosHandlers({
      fetchImpl: vi.fn(async () => ok()),
      limit: 100,
      burstLimit: 1,
      burstWindowMs: 10_000,
      now: () => 1_000,
    });

    expect((await handlers.GET(request("tip"))).status).toBe(200);

    const blocked = await handlers.GET(request("tip"));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("x-ratelimit-limit")).toBe("1");
    expect(blocked.headers.get("retry-after")).toBe("10");
  });

  it("limita los envíos de transacciones", async () => {
    const handlers = createKoiosHandlers({
      fetchImpl: vi.fn(async () => ok()),
      submitLimit: 1,
      now: () => 1_000,
    });
    const post = () =>
      handlers.POST(
        request("submittx", {
          method: "POST",
          body: new Uint8Array([1]),
          headers: { "content-type": "application/cbor" },
        }),
      );

    expect((await post()).status).toBe(200);

    const blocked = await post();
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("x-ratelimit-limit")).toBe("1");
  });

  it("reintenta lecturas 5xx y las cachea", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("down", { status: 503 }))
      .mockResolvedValueOnce(ok("[]"));
    const handlers = createKoiosHandlers({ fetchImpl });

    const response = await handlers.GET(request("tip"));

    expect(response.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(response.headers.get("cache-control")).toBe(
      "public, s-maxage=1, stale-while-revalidate=5",
    );
  });

  it("no reintenta submittx aunque Koios devuelva 503", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () => new Response("down", { status: 503 }),
    );
    const handlers = createKoiosHandlers({ fetchImpl });

    const response = await handlers.POST(
      request("submittx", {
        method: "POST",
        body: new Uint8Array([1]),
        headers: { "content-type": "application/cbor" },
      }),
    );

    expect(response.status).toBe(503);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("rechaza endpoints fuera de la allowlist", async () => {
    const fetchImpl = vi.fn(async () => ok());
    const handlers = createKoiosHandlers({ fetchImpl });

    const response = await handlers.GET(request("asset_info"));

    expect(response.status).toBe(404);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rechaza métodos que no sean GET o POST", async () => {
    const handlers = createKoiosHandlers({ fetchImpl: vi.fn(async () => ok()) });

    expect((await handlers.GET(request("tip", { method: "DELETE" }))).status).toBe(405);
  });

  it("devuelve 413 si el cuerpo supera el tope", async () => {
    const handlers = createKoiosHandlers({ fetchImpl: vi.fn(async () => ok()) });

    const response = await handlers.POST(
      request("submittx", {
        method: "POST",
        body: "x",
        headers: { "content-length": "1000001" },
      }),
    );

    expect(response.status).toBe(413);
  });

  it("devuelve 502 si Koios no responde", async () => {
    const handlers = createKoiosHandlers({
      fetchImpl: vi.fn(async () => {
        throw new Error("network down");
      }),
    });

    const response = await handlers.GET(request("tip"));

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "koios_unreachable" });
  });
});
