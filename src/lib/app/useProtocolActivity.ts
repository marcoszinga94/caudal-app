import { useCallback, useEffect, useRef, useState } from "react";

import {
  ACTIVITY_MAX,
  ACTIVITY_PAGE,
  fetchProtocolActivity,
  type ProtocolEvent,
} from "../cardano/activity";
import { friendlyError } from "./errors";
import type { Locale } from "../../i18n";

/** Carga perezosa del historial on-chain: solo cuando el admin abre la solapa. */
export function useProtocolActivity(
  scriptAddress: string | null,
  nftPolicyId: string | null,
  enabled: boolean,
  locale: Locale = "en",
) {
  const [events, setEvents] = useState<ProtocolEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(ACTIVITY_PAGE);
  const request = useRef(0);

  const load = useCallback(
    async (nextLimit: number): Promise<void> => {
      if (!scriptAddress) return;
      const id = ++request.current;
      setLoading(true);
      setError(null);
      try {
        const next = await fetchProtocolActivity(scriptAddress, nftPolicyId, nextLimit);
        if (request.current === id) setEvents(next);
      } catch (err) {
        if (request.current === id) setError(friendlyError(err, locale));
      } finally {
        if (request.current === id) setLoading(false);
      }
    },
    [scriptAddress, nftPolicyId, locale],
  );

  useEffect(() => {
    if (enabled && scriptAddress) void load(limit);
  }, [enabled, scriptAddress, nftPolicyId, limit, load]);

  useEffect(() => {
    setEvents([]);
    setLimit(ACTIVITY_PAGE);
  }, [scriptAddress]);

  const loadMore = useCallback((): void => {
    setLimit((current) => Math.min(current + ACTIVITY_PAGE, ACTIVITY_MAX));
  }, []);

  const refresh = useCallback((): void => {
    void load(limit);
  }, [load, limit]);

  return {
    events,
    loading,
    error,
    hasMore: events.length >= limit && limit < ACTIVITY_MAX,
    loadMore,
    refresh,
  };
}
