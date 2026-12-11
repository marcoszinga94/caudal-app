import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { deserializeAddress, type Signer } from "@meshsdk/core";

import { config, isChainReady, missingConfig } from "../cardano/config";
import { accruedAt, clearProviderCache, fetchPaused, fetchStreams } from "../cardano/chain";
import { streamScript } from "../cardano/scripts";
import { cancelStreamTx, claimStreamTx, createStreamTx } from "../cardano/tx";
import {
  creationFeeLovelace,
  MAX_STREAM_LOVELACE,
  MIN_STREAM_LOVELACE,
  type ViewStream,
} from "./model";
import type { Session } from "./session";
import { friendlyError, UserFacingError } from "./errors";
import type { Locale } from "../../i18n";
import { appCopy } from "../../i18n/app";
import { errorMessages } from "../../i18n/errors";
import { recipientPaymentAddress, rememberRecipientAddress } from "./recipients";

const wait = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });

export type PendingCreatePhase = "signing" | "submitting" | "indexing";

export type PendingCreate = {
  recipient: string;
  total: number;
  start: number;
  end: number;
  phase: PendingCreatePhase;
};

export type StreamStore = {
  streams: ViewStream[];
  loading: boolean;
  /** Primer refresh terminado: recién ahí se conocen los permisos de la wallet. */
  loaded: boolean;
  pending: string | null;
  /** Preview del stream que se está firmando/enviando/indexando. */
  pendingCreate: PendingCreate | null;
  error: string | null;
  errorDetail: string | null;
  progress: string | null;
  paused: boolean | null;
  /** Última lectura exitosa de la cadena, en ms. */
  updatedAt: number | null;
  scriptAddress: string | null;
  nftPolicyId: string | null;
  missing: string[];
  refresh: () => Promise<void>;
  create: (input: {
    recipientAddress: string;
    totalLovelace: number;
    days: number;
  }) => Promise<void>;
  claim: (stream: ViewStream) => Promise<void>;
  cancel: (stream: ViewStream) => Promise<void>;
};

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

function safeJson(value: unknown): string {
  try {
    return typeof value === "string" ? value : JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** Texto técnico completo: mensaje, causa del proveedor y detalles del ledger. */
function describeError(error: unknown, depth = 0): string {
  if (error === null || error === undefined) return "";
  if (!(error instanceof Error)) return safeJson(error);
  if (depth > 4) return error.message;
  const lines = [`${error.name}: ${error.message}`];
  const anyError = error as Error & {
    code?: unknown;
    status?: unknown;
    details?: unknown;
    cause?: unknown;
    response?: { data?: unknown; status?: unknown };
  };
  for (const key of ["code", "status", "details"] as const) {
    if (anyError[key] !== undefined) lines.push(`${key}: ${safeJson(anyError[key])}`);
  }
  if (anyError.response?.data !== undefined) {
    lines.push(`response: ${safeJson(anyError.response.data)}`);
  }
  if (anyError.cause) lines.push(`cause: ${describeError(anyError.cause, depth + 1)}`);
  return lines.join("\n").slice(0, 4_000);
}

// Mesh no siempre puede confirmar la entrega aunque la transacción haya entrado:
// en ese caso lanza un error ambiguo. Antes de mostrarlo, reconciliamos contra
// la cadena para no reportar como fallo algo que sí se envió.
const AMBIGUOUS_DELIVERY = "the ledger refused the transaction";

export function useStreams(session: Session | null, locale: Locale = "en"): StreamStore {
  const copy = appCopy[locale];
  const [streams, setStreams] = useState<ViewStream[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [paused, setPaused] = useState<boolean | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [pendingCreate, setPendingCreate] = useState<PendingCreate | null>(null);
  const watcher = useRef<AbortController | null>(null);

  const missing = missingConfig();

  const script = useMemo(() => {
    if (!isChainReady()) return null;
    try {
      return streamScript();
    } catch {
      return null;
    }
  }, []);
  const scriptAddress = script?.address ?? null;
  const nftPolicyId = script?.nftPolicyId ?? null;

  useEffect(() => {
    setStreams([]);
    setLoaded(false);
    setPaused(null);
    setUpdatedAt(null);
    setError(null);
    setErrorDetail(null);
    setProgress(null);
    setPendingCreate(null);
  }, [session]);

  useEffect(() => {
    watcher.current?.abort();
    return () => watcher.current?.abort();
  }, [session]);

  useEffect(() => {
    if (!pendingCreate || !session) return;
    const found = streams.some(
      (stream) =>
        stream.sender === session.pkh &&
        stream.recipient === pendingCreate.recipient &&
        stream.total === pendingCreate.total,
    );
    if (found) setPendingCreate(null);
  }, [streams, pendingCreate, session]);

  const clearError = useCallback((): void => {
    setError(null);
    setErrorDetail(null);
  }, []);

  const setFailure = useCallback(
    (err: unknown): void => {
      setError(friendlyError(err, locale));
      setErrorDetail(describeError(err));
    },
    [locale],
  );

  const refresh = useCallback(async () => {
    if (!session) return;
    if (!isChainReady() || !scriptAddress) {
      setError(errorMessages[locale].configMissing);
      setErrorDetail(null);
      setLoaded(true);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [chainStreams, pausedState] = await Promise.all([
        fetchStreams(scriptAddress, nftPolicyId ?? undefined),
        fetchPaused(),
      ]);
      setStreams(
        chainStreams.map((stream) => ({
          id: `${stream.utxo.input.txHash}#${stream.utxo.input.outputIndex}`,
          sender: stream.sender,
          recipient: stream.recipient,
          total: stream.total,
          start: stream.start,
          end: stream.end,
          withdrawn: stream.withdrawn,
          status: "active" as const,
          seedTx: stream.seedTx,
          seedIndex: stream.seedIndex,
          utxo: stream.utxo,
        })),
      );
      setPaused(pausedState);
      setUpdatedAt(Date.now());
    } catch (err) {
      setFailure(err);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [session, scriptAddress, nftPolicyId, setFailure]);

  useEffect(() => {
    if (session && isChainReady()) void refresh();
  }, [session, refresh]);

  const snapshotIds = useCallback(() => new Set(streams.map((stream) => stream.id)), [streams]);

  const didLand = useCallback(
    async (before: Set<string>): Promise<boolean> => {
      if (!scriptAddress) return false;
      for (const delay of [0, 2500, 5000]) {
        if (delay > 0) await new Promise((resolve) => window.setTimeout(resolve, delay));
        try {
          const chainStreams = await fetchStreams(scriptAddress, nftPolicyId ?? undefined);
          const current = chainStreams.map(
            (stream) => `${stream.utxo.input.txHash}#${stream.utxo.input.outputIndex}`,
          );
          if (current.length !== before.size || current.some((id) => !before.has(id))) {
            return true;
          }
        } catch {
          // La cadena puede tardar en indexar; seguimos intentando.
        }
      }
      return false;
    },
    [scriptAddress, nftPolicyId],
  );

  /**
   * Koios puede tardar en indexar la tx. Refrescamos en segundo plano hasta
   * que aparece el stream nuevo, sin obligar a recargar la página.
   */
  const watchForNewStream = useCallback(
    (before: Set<string>): void => {
      if (!scriptAddress) return;
      watcher.current?.abort();
      const controller = new AbortController();
      watcher.current = controller;

      const run = async (): Promise<void> => {
        for (const ms of [2_000, 4_000, 8_000, 12_000, 16_000]) {
          await wait(ms, controller.signal);
          if (controller.signal.aborted) return;
          // El provider cachea UTxOs: limpiar antes de cada intento.
          clearProviderCache();
          try {
            const chainStreams = await fetchStreams(scriptAddress, nftPolicyId ?? undefined);
            const current = chainStreams.map(
              (stream) => `${stream.utxo.input.txHash}#${stream.utxo.input.outputIndex}`,
            );
            if (current.length !== before.size || current.some((id) => !before.has(id))) {
              setPendingCreate(null);
              await refresh();
              return;
            }
          } catch {
            // La cadena puede tardar en indexar; seguimos intentando.
          }
        }
        setPendingCreate(null);
      };

      void run();
    },
    [scriptAddress, nftPolicyId, refresh],
  );

  const waitForStreamGone = useCallback(
    async (id: string, signal: AbortSignal): Promise<boolean> => {
      if (!scriptAddress) return false;
      for (const ms of [0, 2_000, 4_000, 8_000, 12_000, 16_000]) {
        if (ms > 0) await wait(ms, signal);
        if (signal.aborted) return false;
        clearProviderCache();
        try {
          const chainStreams = await fetchStreams(scriptAddress, nftPolicyId ?? undefined);
          const stillThere = chainStreams.some(
            (stream) => `${stream.utxo.input.txHash}#${stream.utxo.input.outputIndex}` === id,
          );
          if (!stillThere) return true;
        } catch {
          // Koios puede tardar en reflejar la cancelación; seguimos intentando.
        }
      }
      return false;
    },
    [scriptAddress, nftPolicyId],
  );

  const handleSubmitError = useCallback(
    async (error: unknown, before: Set<string>): Promise<void> => {
      const text = message(error);
      if (text.includes(AMBIGUOUS_DELIVERY) && (await didLand(before))) {
        clearProviderCache();
        await refresh();
        return;
      }
      setFailure(error);
    },
    [didLand, refresh, setFailure],
  );

  const create = useCallback<StreamStore["create"]>(
    async (input) => {
      if (!session) return;
      setPending("create");
      clearError();
      const before = snapshotIds();
      try {
        if (
          !Number.isSafeInteger(input.totalLovelace) ||
          input.totalLovelace < MIN_STREAM_LOVELACE ||
          input.totalLovelace > MAX_STREAM_LOVELACE
        ) {
          throw new UserFacingError("streamAmountRange");
        }
        if (!Number.isInteger(input.days) || input.days < 1 || input.days > 365) {
          throw new UserFacingError("streamDurationRange");
        }
        let recipientPkh: string;
        try {
          recipientPkh = deserializeAddress(input.recipientAddress).pubKeyHash ?? "";
        } catch {
          throw new UserFacingError("recipientInvalidHint");
        }
        if (!recipientPkh) throw new UserFacingError("recipientInvalid");
        rememberRecipientAddress(recipientPkh, input.recipientAddress.trim());

        const startedAt = Date.now();
        setPendingCreate({
          recipient: recipientPkh,
          total: input.totalLovelace,
          start: startedAt,
          end: startedAt + input.days * 86_400_000,
          phase: "signing",
        });

        const built = await createStreamTx(session.wallet, {
          senderPkh: session.pkh,
          recipientPkh,
          totalLovelace: input.totalLovelace,
          days: input.days,
        });
        await built.sign({ signers: session.wallet as unknown as Signer });
        setPendingCreate((prev) => (prev ? { ...prev, phase: "submitting" } : prev));
        await built.submit();
        setPendingCreate((prev) => (prev ? { ...prev, phase: "indexing" } : prev));
        clearProviderCache();
        await refresh();
        watchForNewStream(before);
      } catch (err) {
        setPendingCreate(null);
        await handleSubmitError(err, before);
      } finally {
        setPending(null);
      }
    },
    [
      session,
      refresh,
      snapshotIds,
      handleSubmitError,
      clearError,
      watchForNewStream,
      copy.progress,
    ],
  );

  const claim = useCallback<StreamStore["claim"]>(
    async (stream) => {
      if (!session) return;
      setPending(stream.id);
      clearError();
      setProgress(null);
      const before = snapshotIds();
      try {
        if (!stream.utxo) throw new UserFacingError("streamNotOnChain");
        const built = await claimStreamTx(
          session.wallet,
          {
            utxo: stream.utxo,
            sender: stream.sender,
            recipient: stream.recipient,
            total: stream.total,
            start: stream.start,
            end: stream.end,
            withdrawn: stream.withdrawn,
            seedTx: stream.seedTx,
            seedIndex: stream.seedIndex,
          },
          session.address,
          {
            onProgress: (key) => setProgress(key ? copy.progress[key] : null),
          },
        );
        setProgress(copy.progress.signingClaim);
        await built.sign({ signers: session.wallet as unknown as Signer });
        setProgress(copy.progress.sending);
        await built.submit();
        setProgress(null);
        clearProviderCache();
        await refresh();
      } catch (err) {
        setProgress(null);
        await handleSubmitError(err, before);
      } finally {
        setPending(null);
        setProgress(null);
      }
    },
    [session, refresh, snapshotIds, handleSubmitError, clearError, copy.progress],
  );

  const cancel = useCallback<StreamStore["cancel"]>(
    async (stream) => {
      if (!session) return;
      setPending(stream.id);
      clearError();
      setProgress(null);
      watcher.current?.abort();
      const controller = new AbortController();
      watcher.current = controller;
      const before = snapshotIds();
      try {
        if (!stream.utxo) throw new UserFacingError("streamNotOnChain");
        const built = await cancelStreamTx(
          session.wallet,
          {
            utxo: stream.utxo,
            sender: stream.sender,
            recipient: stream.recipient,
            total: stream.total,
            start: stream.start,
            end: stream.end,
            withdrawn: stream.withdrawn,
            seedTx: stream.seedTx,
            seedIndex: stream.seedIndex,
          },
          await recipientPaymentAddress(stream.recipient),
          {
            onProgress: (key) => setProgress(key ? copy.progress[key] : null),
          },
        );
        setProgress(copy.progress.signingCancel);
        await built.sign({ signers: session.wallet as unknown as Signer });
        setProgress(copy.progress.sending);
        await built.submit();
        setProgress(copy.progress.confirmingCancel);
        clearProviderCache();
        await refresh();
        if (await waitForStreamGone(stream.id, controller.signal)) {
          clearProviderCache();
          await refresh();
        }
      } catch (err) {
        watcher.current?.abort();
        setProgress(null);
        await handleSubmitError(err, before);
      } finally {
        setPending(null);
        setProgress(null);
      }
    },
    [
      session,
      refresh,
      snapshotIds,
      handleSubmitError,
      clearError,
      waitForStreamGone,
      copy.progress,
    ],
  );

  return {
    streams,
    loading,
    loaded,
    pending,
    error,
    errorDetail,
    progress,
    paused,
    updatedAt,
    scriptAddress,
    nftPolicyId,
    missing,
    pendingCreate,
    refresh,
    create,
    claim,
    cancel,
  };
}

export const streamTotals = (streams: ViewStream[], now: number) => {
  const active = streams.filter((stream) => stream.status === "active");
  return {
    active: active.length,
    available: active.reduce(
      (sum, stream) =>
        sum +
        Math.max(accruedAt(stream.total, stream.start, stream.end, now) - stream.withdrawn, 0),
      0,
    ),
    fee: streams.reduce(
      (sum, stream) => sum + creationFeeLovelace(stream.total, config.createFeeBps),
      0,
    ),
  };
};
