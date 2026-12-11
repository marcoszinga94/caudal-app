import { FixedWindowLimiter } from "./rateLimit.js";
import { fetchWithRetry } from "../http/retry.js";

/** Endpoints de Koios que la app puede usar a través del proxy. */
export const KOIOS_ENDPOINTS = new Set([
  "tip",
  "epoch_params",
  "address_info",
  "address_txs",
  "tx_info",
  "tx_utxos",
  "tx_cbor",
  "block_info",
  "credential_utxos",
  "submittx",
]);

export type KoiosNetwork = "preprod" | "mainnet";

/** Upstream de Koios según la red; el proxy no habla cross-origin con el cliente. */
export function koiosBaseUrlForNetwork(network: KoiosNetwork): string {
  return network === "mainnet"
    ? "https://api.koios.rest/api/v1"
    : "https://preprod.koios.rest/api/v1";
}

const DEFAULT_BASE_URL = koiosBaseUrlForNetwork("preprod");
const DEFAULT_LIMIT = 120;
const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_BURST_LIMIT = 40;
const DEFAULT_BURST_WINDOW_MS = 10_000;
const DEFAULT_SUBMIT_LIMIT = 10;
const MAX_BODY_BYTES = 1_000_000;

// Cache corta solo para lecturas que toleran unos segundos de staleness.
const CACHE_POLICIES: Record<string, string> = {
  tip: "public, s-maxage=1, stale-while-revalidate=5",
  epoch_params: "public, s-maxage=60, stale-while-revalidate=300",
  block_info: "public, s-maxage=10, stale-while-revalidate=60",
};

export type KoiosProxyOptions = {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  limit?: number;
  windowMs?: number;
  burstLimit?: number;
  burstWindowMs?: number;
  submitLimit?: number;
  submitWindowMs?: number;
  now?: () => number;
};

const json = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });

const clientKey = (request: Request): string => {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || "unknown";
};

const endpointOf = (request: Request): string | null => {
  const pathname = new URL(request.url).pathname;
  const match = /^\/api\/koios\/([^/]+)\/?$/.exec(pathname);
  return match?.[1] ?? null;
};

/**
 * Crea los handlers Web de Vercel para `/api/koios/*`. El proxy mantiene la
 * allowlist de endpoints, reenvía método, query, cuerpo y content-type, y
 * aplica un límite por IP para que la app no sea un proxy abierto a Koios.
 */
export function createKoiosHandlers(options: KoiosProxyOptions = {}) {
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => Date.now());
  const minuteLimiter = new FixedWindowLimiter(
    options.limit ?? DEFAULT_LIMIT,
    options.windowMs ?? DEFAULT_WINDOW_MS,
  );
  const burstLimiter = new FixedWindowLimiter(
    options.burstLimit ?? DEFAULT_BURST_LIMIT,
    options.burstWindowMs ?? DEFAULT_BURST_WINDOW_MS,
  );
  const submitLimiter = new FixedWindowLimiter(
    options.submitLimit ?? DEFAULT_SUBMIT_LIMIT,
    options.submitWindowMs ?? DEFAULT_WINDOW_MS,
  );

  const handle = async (request: Request): Promise<Response> => {
    const endpoint = endpointOf(request);
    if (!endpoint || !KOIOS_ENDPOINTS.has(endpoint)) {
      return json(404, { error: "not_found" });
    }

    if (request.method !== "GET" && request.method !== "POST") {
      return json(405, { error: "method_not_allowed" });
    }

    const timestamp = now();
    const key = clientKey(request);
    const minute = minuteLimiter.check(key, timestamp);
    const burst = burstLimiter.check(key, timestamp);
    // `submittx` es la única escritura: un límite más bajo evita spam de txs.
    const submit =
      endpoint === "submittx"
        ? submitLimiter.check(`submit:${key}`, timestamp)
        : null;

    if (minuteLimiter.size > 10_000) minuteLimiter.prune(timestamp);
    if (burstLimiter.size > 10_000) burstLimiter.prune(timestamp);
    if (submitLimiter.size > 10_000) submitLimiter.prune(timestamp);

    const blocked = [minute, burst, submit].find(
      (candidate) => candidate !== null && !candidate.allowed,
    );
    const decision = blocked ?? minute;

    const limitHeaders: Record<string, string> = {
      "x-ratelimit-limit": String(decision.limit),
      "x-ratelimit-remaining": String(decision.remaining),
      "x-ratelimit-reset": String(Math.ceil(decision.resetAt / 1000)),
    };

    if (!decision.allowed) {
      const retryAfter = Math.max(1, Math.ceil((decision.resetAt - timestamp) / 1000));
      return json(
        429,
        { error: "rate_limited" },
        { ...limitHeaders, "retry-after": String(retryAfter) },
      );
    }

    const url = new URL(`${baseUrl}/${endpoint}`);
    new URL(request.url).searchParams.forEach((value, key) => {
      // Vercel agrega el catch-all de la ruta como query (`...path=tip`); no es
      // parte de la API de Koios y PostgREST lo interpreta como tree path.
      if (key.startsWith("...")) return;
      url.searchParams.append(key, value);
    });

    const headers: Record<string, string> = {
      accept: request.headers.get("accept") ?? "application/json",
    };
    const contentType = request.headers.get("content-type");
    if (contentType) headers["content-type"] = contentType;

    const init: RequestInit = { method: request.method, headers, cache: "no-store" };

    if (request.method === "POST") {
      const contentLength = Number(request.headers.get("content-length") ?? 0);
      if (contentLength > MAX_BODY_BYTES) {
        return json(413, { error: "payload_too_large" }, limitHeaders);
      }
      init.body = await request.arrayBuffer();
    }

    try {
      const upstream = await fetchWithRetry(url.toString(), init, {
        fetchImpl,
        // `submittx` no es idempotente: un reintento podría duplicar el envío.
        attempts: endpoint === "submittx" ? 1 : 3,
        baseDelayMs: 150,
        maxDelayMs: 1_000,
      });
      const cacheControl =
        request.method === "GET"
          ? (CACHE_POLICIES[endpoint] ?? "no-store")
          : "no-store";
      return new Response(await upstream.arrayBuffer(), {
        status: upstream.status,
        headers: {
          ...limitHeaders,
          "content-type":
            upstream.headers.get("content-type") ?? "application/octet-stream",
          "cache-control": cacheControl,
        },
      });
    } catch {
      return json(502, { error: "koios_unreachable" }, limitHeaders);
    }
  };

  return {
    GET: (request: Request): Promise<Response> => handle(request),
    POST: (request: Request): Promise<Response> => handle(request),
  };
}
