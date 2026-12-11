import { useCallback, useEffect, useMemo, useState } from "react";

import type { Locale } from "../../i18n";
import { clearProviderCache } from "../cardano/chain";
import { settingsDeployment } from "../cardano/config";
import { ProtocolSettings, type SettingsState } from "../cardano/settings";
import { friendlyError } from "./errors";
import type { Session } from "./session";

export type ProtocolSettingsBusy = "read" | "propose" | "apply" | null;

/** Cada cuánto se consulta el tip mientras hay una propuesta pendiente. */
const READY_POLL_MS = 5_000;

export type ProtocolSettingsController = {
  configured: boolean;
  canAdmin: boolean;
  paused: boolean | null;
  pending: SettingsState["pending"];
  /** `true` cuando el tiempo de cadena ya alcanzó `applyAfter`. */
  readyToApply: boolean;
  busy: ProtocolSettingsBusy;
  error: string | null;
  refresh: () => Promise<void>;
  propose: (paused: boolean) => Promise<void>;
  apply: () => Promise<void>;
};

/**
 * Estado y acciones del Settings del protocolo. El admin puede proponer un
 * cambio y aplicarlo cuando vence la ventana de la propuesta.
 */
export function useProtocolSettings(
  session: Session | null,
  locale: Locale,
  enabled: boolean,
): ProtocolSettingsController {
  const deployment = useMemo(() => settingsDeployment(), []);
  const [paused, setPaused] = useState<boolean | null>(null);
  const [pending, setPending] = useState<SettingsState["pending"]>(null);
  const [readyToApply, setReadyToApply] = useState(false);
  const [busy, setBusy] = useState<ProtocolSettingsBusy>(null);
  const [error, setError] = useState<string | null>(null);

  const client = useMemo(
    () => (deployment && session ? new ProtocolSettings(session.wallet, deployment) : null),
    [deployment, session],
  );
  const canAdmin = Boolean(deployment && session && session.pkh === deployment.authKeyHash);

  const refresh = useCallback(async (): Promise<void> => {
    if (!client) return;
    setBusy("read");
    setError(null);
    try {
      const state = await client.read();
      setPaused(state.paused);
      setPending(state.pending);
    } catch (err) {
      setError(friendlyError(err, locale));
    } finally {
      setBusy(null);
    }
  }, [client, locale]);

  // El apply es válido recién cuando el tip de la cadena alcanza `applyAfter`.
  // Comparar con `Date.now()` habilita antes de tiempo porque el tip va atrasado.
  useEffect(() => {
    if (!client || !pending) {
      setReadyToApply(false);
      return;
    }
    let cancelled = false;
    const check = async (): Promise<void> => {
      try {
        const tip = await client.chainNow();
        if (!cancelled) setReadyToApply(tip >= pending.applyAfter);
      } catch {
        // Sin lectura del tip no habilitamos: el apply volvería a rechazarse.
      }
    };
    setReadyToApply(false);
    void check();
    const timer = window.setInterval(() => void check(), READY_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [client, pending]);

  const propose = useCallback(
    async (next: boolean): Promise<void> => {
      if (!client || !canAdmin) return;
      setBusy("propose");
      setError(null);
      try {
        const { built, applyAfter } = await client.proposePaused(next);
        await built.sign();
        await built.submit();
        setPending({ paused: next, applyAfter });
        clearProviderCache();
      } catch (err) {
        setError(friendlyError(err, locale));
      } finally {
        setBusy(null);
      }
    },
    [canAdmin, client, locale],
  );

  const apply = useCallback(async (): Promise<void> => {
    if (!client || !canAdmin) return;
    setBusy("apply");
    setError(null);
    try {
      const built = await client.apply();
      await built.sign();
      await built.submit();
      setPending(null);
      setPaused(null);
      clearProviderCache();
      await refresh();
    } catch (err) {
      setError(friendlyError(err, locale));
      setBusy(null);
    }
  }, [canAdmin, client, locale, refresh]);

  useEffect(() => {
    if (enabled) void refresh();
  }, [enabled, refresh]);

  return {
    configured: Boolean(deployment),
    canAdmin,
    paused,
    pending,
    readyToApply,
    busy,
    error,
    refresh,
    propose,
    apply,
  };
}
