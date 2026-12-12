import { useCallback, useEffect, useState } from "react";

import { config } from "../cardano/config";
import { fetchPayrollHistory } from "../cardano/payroll";
import { buildPassportPayload, payrollMetrics } from "../passport/metrics";
import { signPassport } from "../passport/sign";
import type {
  PassportEnvelope,
  PassportMetrics,
  PassportNetwork,
  PayrollStream,
} from "../passport/types";
import { friendlyError } from "./errors";
import type { Session } from "./session";
import type { Locale } from "../../i18n";

// Estado del pasaporte en el panel del trabajador. La foto (`snapshotAt`) se
// congela al leer la cadena: firmar y verificar usan el mismo instante, así
// que el paso del tiempo no invalida la atestación.

export type PayrollPassportStore = {
  streams: PayrollStream[];
  metrics: PassportMetrics | null;
  snapshotAt: number | null;
  sources: string[];
  loading: boolean;
  signing: boolean;
  error: string | null;
  envelope: PassportEnvelope | null;
  privateMode: boolean;
  setPrivateMode: (value: boolean) => void;
  refresh: () => Promise<void>;
  sign: () => Promise<void>;
};

export function usePayrollPassport(
  session: Session | null,
  scriptAddress: string | null,
  receiptPolicy: string | null,
  locale: Locale = "es",
): PayrollPassportStore {
  const [streams, setStreams] = useState<PayrollStream[]>([]);
  const [metrics, setMetrics] = useState<PassportMetrics | null>(null);
  const [snapshotAt, setSnapshotAt] = useState<number | null>(null);
  const [sources, setSources] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [envelope, setEnvelope] = useState<PassportEnvelope | null>(null);
  const [privateMode, setPrivateModeState] = useState(false);

  const reset = useCallback((): void => {
    setStreams([]);
    setMetrics(null);
    setSnapshotAt(null);
    setSources([]);
    setEnvelope(null);
    setError(null);
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    if (!session || !scriptAddress || !receiptPolicy) return;
    setLoading(true);
    setError(null);
    try {
      const at = Date.now();
      const history = await fetchPayrollHistory(scriptAddress, receiptPolicy, session.pkh, at);
      setStreams(history.streams);
      setSources(history.sources);
      setSnapshotAt(at);
      setMetrics(payrollMetrics(history.streams, at));
      // Cambió la foto: la firma anterior deja de corresponder.
      setEnvelope(null);
    } catch (err) {
      setError(friendlyError(err, locale));
    } finally {
      setLoading(false);
    }
  }, [session, scriptAddress, receiptPolicy, locale]);

  useEffect(() => {
    reset();
    if (session && scriptAddress && receiptPolicy) void refresh();
  }, [session, scriptAddress, receiptPolicy, refresh, reset]);

  const setPrivateMode = useCallback((value: boolean): void => {
    setPrivateModeState(value);
    // El payload firmado incluye u omite el detalle: hay que volver a firmar.
    setEnvelope(null);
  }, []);

  const sign = useCallback(async (): Promise<void> => {
    if (!session || !scriptAddress || !receiptPolicy || snapshotAt === null) return;
    setSigning(true);
    setError(null);
    try {
      const payload = buildPassportPayload({
        workerPkh: session.pkh,
        workerAddress: session.address,
        network: config.network as PassportNetwork,
        scriptAddress,
        receiptPolicy,
        snapshotAt,
        streams,
        sources,
        privateMode,
      });
      const signed = await signPassport(session.wallet, session.address, payload);
      setEnvelope(signed);
    } catch (err) {
      setError(friendlyError(err, locale));
    } finally {
      setSigning(false);
    }
  }, [session, scriptAddress, receiptPolicy, snapshotAt, streams, sources, privateMode, locale]);

  return {
    streams,
    metrics,
    snapshotAt,
    sources,
    loading,
    signing,
    error,
    envelope,
    privateMode,
    setPrivateMode,
    refresh,
    sign,
  };
}
