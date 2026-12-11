/** Códigos que tiene sentido reintentar en lecturas de Koios. */
export const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

export type RetryOptions = {
  /** Intentos totales, incluido el primero. Default: 3. */
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
};

/** `Retry-After` en milisegundos; acepta segundos o fecha HTTP. */
export function retryAfterMs(response: Response): number | null {
  const raw = response.headers?.get("retry-after");
  if (!raw) return null;

  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;

  const date = Date.parse(raw);
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());

  return null;
}

/**
 * Fetch con reintentos y backoff exponencial + jitter. Respeta `Retry-After`
 * si entra dentro de `maxDelayMs`; si el servidor pide esperar más, devuelve la
 * respuesta para no bloquear la operación.
 */
export async function fetchWithRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
  options: RetryOptions = {},
): Promise<Response> {
  const attempts = Math.max(1, Math.floor(options.attempts ?? 3));
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 200);
  const maxDelayMs = Math.max(0, options.maxDelayMs ?? 1_500);
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep =
    options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const random = options.random ?? Math.random;

  const backoff = (attempt: number): number => {
    const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
    return Math.round(exponential * (0.5 + random() * 0.5));
  };

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetchImpl(input, init);

      if (!RETRYABLE_STATUS.has(response.status) || attempt === attempts - 1) {
        return response;
      }

      const after = retryAfterMs(response);
      if (after !== null && after > maxDelayMs) return response;

      try {
        await response.body?.cancel();
      } catch {
        // El cuerpo ya se consumió o no se puede cancelar: seguimos.
      }
      await sleep(after ?? backoff(attempt));
    } catch (error) {
      if (attempt === attempts - 1) throw error;
      await sleep(backoff(attempt));
    }
  }

  throw new Error("fetchWithRetry: sin respuesta");
}
