// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { fetchWithRetry, RETRYABLE_STATUS, retryAfterMs } from "./retry";

const response = (status: number, headers: Record<string, string> = {}): Response =>
  new Response("body", { status, headers });

describe("fetchWithRetry", () => {
  it("devuelve la primera respuesta exitosa sin dormir", async () => {
    const fetchImpl = vi.fn(async () => response(200));
    const sleep = vi.fn(async () => {});

    const result = await fetchWithRetry("https://koios.test/tip", undefined, {
      fetchImpl,
      sleep,
    });

    expect(result.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("reintenta un 429 y respeta Retry-After", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response(429, { "retry-after": "1" }))
      .mockResolvedValueOnce(response(200));
    const sleep = vi.fn(async () => {});

    const result = await fetchWithRetry("https://koios.test/tip", undefined, {
      fetchImpl,
      sleep,
    });

    expect(result.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(1_000);
  });

  it("reintenta errores de red con backoff", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(response(200));
    const sleep = vi.fn(async () => {});

    const result = await fetchWithRetry("https://koios.test/tip", undefined, {
      fetchImpl,
      sleep,
      baseDelayMs: 200,
      random: () => 0.5,
    });

    expect(result.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(150);
  });

  it("devuelve el último 5xx después de agotar los intentos", async () => {
    const fetchImpl = vi.fn(async () => response(503));
    const sleep = vi.fn(async () => {});

    const result = await fetchWithRetry("https://koios.test/tip", undefined, {
      fetchImpl,
      sleep,
      attempts: 3,
    });

    expect(result.status).toBe(503);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it("no reintenta un 400", async () => {
    const fetchImpl = vi.fn(async () => response(400));
    const sleep = vi.fn(async () => {});

    const result = await fetchWithRetry("https://koios.test/tip", undefined, {
      fetchImpl,
      sleep,
    });

    expect(result.status).toBe(400);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("no espera si Retry-After supera el máximo", async () => {
    const fetchImpl = vi.fn(async () => response(429, { "retry-after": "60" }));
    const sleep = vi.fn(async () => {});

    const result = await fetchWithRetry("https://koios.test/tip", undefined, {
      fetchImpl,
      sleep,
      maxDelayMs: 1_000,
    });

    expect(result.status).toBe(429);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});

describe("retryAfterMs", () => {
  it("parsea segundos", () => {
    expect(retryAfterMs(response(429, { "retry-after": "2" }))).toBe(2_000);
  });

  it("devuelve null si no hay header", () => {
    expect(retryAfterMs(response(429))).toBeNull();
  });

  it("parsea una fecha HTTP", () => {
    const future = new Date(Date.now() + 5_000).toUTCString();
    const value = retryAfterMs(response(429, { "retry-after": future }));
    expect(value).toBeGreaterThan(0);
    expect(value).toBeLessThanOrEqual(5_000);
  });
});

describe("RETRYABLE_STATUS", () => {
  it("incluye rate limit y 5xx, no 4xx de cliente", () => {
    expect(RETRYABLE_STATUS.has(429)).toBe(true);
    expect(RETRYABLE_STATUS.has(503)).toBe(true);
    expect(RETRYABLE_STATUS.has(400)).toBe(false);
    expect(RETRYABLE_STATUS.has(404)).toBe(false);
  });
});
