import { useCallback, useEffect, useMemo, useState } from "react";
import { deserializeAddress } from "@meshsdk/core";

import { config, isChainReady, missingConfig } from "../cardano/config";
import {
  accruedAt,
  feeFor,
  fetchPaused,
  fetchStreams,
} from "../cardano/chain";
import { streamScript } from "../cardano/scripts";
import { cancelStreamTx, claimStreamTx, createStreamTx } from "../cardano/tx";
import type { ViewStream } from "./model";
import type { Session } from "./session";

export type StreamStore = {
  streams: ViewStream[];
  loading: boolean;
  pending: string | null;
  error: string | null;
  paused: boolean | null;
  scriptAddress: string | null;
  missing: string[];
  refresh: () => Promise<void>;
  create: (input: { recipientAddress: string; totalLovelace: number; days: number }) => Promise<void>;
  claim: (stream: ViewStream) => Promise<void>;
  cancel: (stream: ViewStream) => Promise<void>;
};

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export function useStreams(session: Session | null): StreamStore {
  const [streams, setStreams] = useState<ViewStream[]>([]);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState<boolean | null>(null);

  const missing = missingConfig();

  const scriptAddress = useMemo(() => {
    if (!isChainReady()) return null;
    try {
      return streamScript().address;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    setStreams([]);
    setPaused(null);
    setError(null);
  }, [session]);

  const refresh = useCallback(async () => {
    if (!session) return;
    if (!isChainReady() || !scriptAddress) {
      setError("Falta configuración de preprod. Revisá el .env del frontend.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [chainStreams, pausedState] = await Promise.all([
        fetchStreams(scriptAddress),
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
          utxo: stream.utxo,
        })),
      );
      setPaused(pausedState);
    } catch (err) {
      setError(message(err));
    } finally {
      setLoading(false);
    }
  }, [session, scriptAddress]);

  useEffect(() => {
    if (session && isChainReady()) void refresh();
  }, [session, refresh]);

  const create = useCallback<StreamStore["create"]>(
    async (input) => {
      if (!session) return;
      setPending("create");
      setError(null);
      try {
        let recipientPkh: string;
        try {
          recipientPkh = deserializeAddress(input.recipientAddress).pubKeyHash ?? "";
        } catch {
          throw new Error(
            "La dirección del trabajador no es válida. Copiala de su wallet en preprod.",
          );
        }
        if (!recipientPkh) throw new Error("La dirección del trabajador no es válida.");

        const built = await createStreamTx(session.wallet, {
          senderPkh: session.pkh,
          recipientPkh,
          totalLovelace: input.totalLovelace,
          days: input.days,
        });
        await built.sign();
        await built.submit();
        await refresh();
      } catch (err) {
        setError(message(err));
      } finally {
        setPending(null);
      }
    },
    [session, refresh],
  );

  const claim = useCallback<StreamStore["claim"]>(
    async (stream) => {
      if (!session) return;
      setPending(stream.id);
      setError(null);
      try {
        if (!stream.utxo) throw new Error("Este stream no viene de la cadena.");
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
          },
          session.address,
        );
        await built.sign();
        await built.submit();
        await refresh();
      } catch (err) {
        setError(message(err));
      } finally {
        setPending(null);
      }
    },
    [session, refresh],
  );

  const cancel = useCallback<StreamStore["cancel"]>(
    async (stream) => {
      if (!session) return;
      setPending(stream.id);
      setError(null);
      try {
        if (!stream.utxo) throw new Error("Este stream no viene de la cadena.");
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
          },
          session.address,
        );
        await built.sign();
        await built.submit();
        await refresh();
      } catch (err) {
        setError(message(err));
      } finally {
        setPending(null);
      }
    },
    [session, refresh],
  );

  return {
    streams,
    loading,
    pending,
    error,
    paused,
    scriptAddress,
    missing,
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
        sum + Math.max(accruedAt(stream.total, stream.start, stream.end, now) - stream.withdrawn, 0),
      0,
    ),
    fee: streams.reduce(
      (sum, stream) => sum + feeFor(stream.withdrawn, config.feeBps),
      0,
    ),
  };
};
