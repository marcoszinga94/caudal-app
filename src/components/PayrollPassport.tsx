import {
  ArrowClockwiseIcon,
  ArrowSquareOutIcon,
  CheckCircleIcon,
  CopyIcon,
  DownloadSimpleIcon,
  FingerprintIcon,
  LockKeyIcon,
  ShieldCheckIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";

import { usePayrollPassport } from "../lib/app/usePayrollPassport";
import { shortPkh } from "../lib/app/admin";
import { formatAda } from "../lib/app/model";
import type { Session } from "../lib/app/session";
import { config } from "../lib/cardano/config";
import { explorerTxUrl } from "../lib/cardano/explorer";
import { intlLocale, localizePath } from "../i18n";
import { useI18n } from "../i18n/context";
import { passportCopy } from "../i18n/passport";

const primaryButton =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-money px-3 py-2 text-sm font-semibold text-void transition duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-void disabled:cursor-not-allowed disabled:opacity-40";

const ghostButton =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40";

const dateFormats = new Map<string, Intl.DateTimeFormat>();

const dateFormat = (locale: "en" | "es"): Intl.DateTimeFormat => {
  const tag = intlLocale[locale];
  let formatter = dateFormats.get(tag);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short" });
    dateFormats.set(tag, formatter);
  }
  return formatter;
};

const formatDate = (value: string | null, locale: "en" | "es"): string =>
  value ? dateFormat(locale).format(new Date(value)) : "—";

export default function PayrollPassport(props: {
  session: Session;
  scriptAddress: string | null;
  nftPolicyId: string | null;
}) {
  const { locale } = useI18n();
  const copy = passportCopy[locale];
  const store = usePayrollPassport(props.session, props.scriptAddress, props.nftPolicyId, locale);
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "error" } | null>(null);

  const envelopeJson = useMemo(
    () => (store.envelope ? JSON.stringify(store.envelope, null, 2) : ""),
    [store.envelope],
  );

  useEffect(() => {
    if (store.envelope) setNotice({ text: copy.worker.signed, tone: "ok" });
    else setNotice(null);
  }, [store.envelope, copy.worker.signed]);

  const snapshotAge = store.snapshotAt
    ? Math.max(0, Math.round((Date.now() - store.snapshotAt) / 60_000))
    : 0;

  const metrics = store.metrics;
  const canSign = Boolean(metrics && store.streams.length > 0 && !store.loading && !store.signing);

  const handleCopy = async (): Promise<void> => {
    if (!envelopeJson) return;
    try {
      await navigator.clipboard.writeText(envelopeJson);
      setNotice({ text: copy.worker.copied, tone: "ok" });
    } catch {
      setNotice({ text: copy.worker.copyError, tone: "error" });
    }
  };

  const handleDownload = (): void => {
    if (!envelopeJson) return;
    const blob = new Blob([envelopeJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `caudal-passport-${props.session.pkh.slice(0, 8)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleSign = async (): Promise<void> => {
    setNotice(null);
    await store.sign();
  };

  return (
    <section className="neon-frame rounded-2xl p-6" aria-labelledby="passport-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-widest text-neon uppercase">
            <FingerprintIcon size={14} aria-hidden="true" />
            {copy.page.eyebrow}
          </p>
          <h2 id="passport-title" className="mt-2 text-lg font-semibold text-ink">
            {copy.worker.title}
          </h2>
          <p className="mt-2 max-w-xl text-sm text-muted text-pretty">{copy.worker.body}</p>
        </div>
        <button
          type="button"
          className={ghostButton}
          onClick={() => void store.refresh()}
          disabled={store.loading || !props.scriptAddress}
        >
          <ArrowClockwiseIcon size={14} aria-hidden="true" />
          {store.loading ? copy.worker.loading : copy.worker.refresh}
        </button>
      </header>

      {store.error ? (
        <p
          className="mt-4 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
          role="alert"
        >
          {copy.worker.error} {store.error}
        </p>
      ) : null}

      {store.loading && !metrics ? (
        <div className="mt-5 grid grid-cols-2 gap-3" aria-busy="true">
          <div className="h-20 rounded-xl bg-surface-3 motion-safe:animate-pulse" />
          <div className="h-20 rounded-xl bg-surface-3 motion-safe:animate-pulse" />
          <div className="h-20 rounded-xl bg-surface-3 motion-safe:animate-pulse" />
          <div className="h-20 rounded-xl bg-surface-3 motion-safe:animate-pulse" />
        </div>
      ) : null}

      {metrics ? (
        <>
          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricCard
              label={copy.labels.earned}
              value={`${formatAda(metrics.earnedLovelace, locale)} ${copy.labels.ada}`}
              tone="money"
            />
            <MetricCard
              label={copy.labels.settled}
              value={`${formatAda(metrics.settledLovelace, locale)} ${copy.labels.ada}`}
            />
            <MetricCard
              label={copy.labels.claimable}
              value={`${formatAda(metrics.claimableLovelace, locale)} ${copy.labels.ada}`}
            />
            <MetricCard
              label={copy.labels.contracted}
              value={`${formatAda(metrics.contractedLovelace, locale)} ${copy.labels.ada}`}
            />
            <MetricCard label={copy.labels.streams} value={String(metrics.streams)} />
            <MetricCard label={copy.labels.employers} value={String(metrics.employers)} />
            <MetricCard label={copy.labels.days} value={String(metrics.daysCovered)} />
            <MetricCard
              label={copy.labels.avgMonthly}
              value={`${formatAda(metrics.averageMonthlyLovelace, locale)} ${copy.labels.ada}`}
            />
          </dl>

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-faint">
            <span>
              {copy.labels.snapshot}:{" "}
              {store.snapshotAt ? dateFormat(locale).format(new Date(store.snapshotAt)) : "—"}
            </span>
            <span aria-hidden="true">·</span>
            <span>{copy.worker.snapshotAge(snapshotAge)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {copy.labels.network}: {config.network}
            </span>
          </div>

          {store.streams.length === 0 ? (
            <p className="mt-4 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-muted">
              {copy.worker.empty}
            </p>
          ) : null}

          {store.streams.length > 0 && !store.privateMode ? (
            <details className="mt-4 rounded-xl border border-line bg-surface-2 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                {copy.worker.detail} ({store.streams.length})
              </summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[40rem] text-left text-xs">
                  <thead className="text-faint">
                    <tr>
                      <th className="py-1 pr-3 font-medium">{copy.labels.receipt}</th>
                      <th className="py-1 pr-3 font-medium">{copy.labels.sender}</th>
                      <th className="py-1 pr-3 font-medium">{copy.labels.status}</th>
                      <th className="py-1 pr-3 text-right font-medium">{copy.labels.total}</th>
                      <th className="py-1 pr-3 text-right font-medium">{copy.labels.earned}</th>
                      <th className="py-1 pr-3 text-right font-medium">{copy.labels.withdrawn}</th>
                      <th className="py-1 text-right font-medium">{copy.labels.end}</th>
                    </tr>
                  </thead>
                  <tbody className="text-muted">
                    {store.streams.map((stream) => (
                      <tr key={stream.key} className="border-t border-line/60">
                        <td className="py-1.5 pr-3 font-mono text-[11px] text-faint">
                          {stream.receipt ? shortPkh(stream.receipt) : "—"}
                        </td>
                        <td className="py-1.5 pr-3 font-mono text-[11px]">
                          {shortPkh(stream.sender)}
                        </td>
                        <td className="py-1.5 pr-3">
                          {stream.status === "active" ? copy.labels.active : copy.labels.closed}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {formatAda(stream.total, locale)}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {formatAda(stream.earned, locale)}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {formatAda(stream.withdrawn, locale)}
                        </td>
                        <td className="py-1.5 text-right tabular-nums">
                          {formatDate(new Date(stream.end).toISOString(), locale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ) : null}

          <div className="mt-4 flex flex-col gap-2 rounded-xl border border-line bg-surface-2 p-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex items-start gap-2 text-xs text-muted">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-[var(--color-money)]"
                checked={store.privateMode}
                onChange={(event) => store.setPrivateMode(event.target.checked)}
              />
              <span>
                <span className="font-semibold text-ink">{copy.worker.privateMode}</span>
                <span className="mt-0.5 block text-faint">{copy.worker.privateModeHint}</span>
              </span>
            </label>
            <button
              type="button"
              className={primaryButton}
              onClick={() => void handleSign()}
              disabled={!canSign}
            >
              <ShieldCheckIcon size={16} aria-hidden="true" />
              {store.signing ? copy.worker.signing : copy.worker.sign}
            </button>
          </div>

          <p className="mt-2 flex items-center gap-1.5 text-xs text-faint">
            <LockKeyIcon size={12} aria-hidden="true" />
            {copy.worker.signHint}
          </p>

          {notice ? (
            <p
              className={
                "mt-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold " +
                (notice.tone === "ok"
                  ? "border-money/30 bg-money/10 text-money"
                  : "border-danger/40 bg-danger/10 text-danger")
              }
              role={notice.tone === "ok" ? "status" : "alert"}
              aria-live="polite"
            >
              {notice.tone === "ok" ? (
                <CheckCircleIcon size={14} aria-hidden="true" />
              ) : (
                <WarningCircleIcon size={14} aria-hidden="true" />
              )}
              {notice.text}
            </p>
          ) : null}

          {store.envelope ? (
            <div className="mt-4 rounded-xl border border-money/30 bg-money/5 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-money">{copy.worker.signed}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={ghostButton} onClick={() => void handleCopy()}>
                    <CopyIcon size={14} aria-hidden="true" />
                    {copy.worker.copy}
                  </button>
                  <button type="button" className={ghostButton} onClick={handleDownload}>
                    <DownloadSimpleIcon size={14} aria-hidden="true" />
                    {copy.worker.download}
                  </button>
                  <a
                    className={ghostButton}
                    href={localizePath("/passport", locale)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ArrowSquareOutIcon size={14} aria-hidden="true" />
                    {copy.worker.verify}
                  </a>
                </div>
              </div>
              <pre className="mt-3 max-h-48 overflow-auto rounded-lg bg-void/60 p-3 text-[11px] leading-relaxed text-faint">
                {envelopeJson}
              </pre>
            </div>
          ) : null}

          <p className="mt-3 text-xs text-faint text-pretty">{copy.worker.privacy}</p>

          {store.sources.length > 0 ? (
            <details className="mt-3 rounded-xl border border-line bg-surface-2 p-3">
              <summary className="cursor-pointer text-xs font-semibold text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                {copy.labels.sources} ({store.sources.length})
              </summary>
              <ul className="mt-2 grid gap-1 text-[11px]">
                {store.sources.slice(0, 10).map((source) => (
                  <li key={source}>
                    <a
                      className="inline-flex items-center gap-1 font-mono text-accent underline underline-offset-4 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      href={explorerTxUrl(source)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {source.slice(0, 16)}…
                      <ArrowSquareOutIcon size={10} aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function MetricCard(props: { label: string; value: string; tone?: "money" }) {
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-3">
      <dt className="text-[11px] text-faint">{props.label}</dt>
      <dd
        className={
          "mt-1 text-sm font-semibold tabular-nums " +
          (props.tone === "money" ? "text-money" : "text-ink")
        }
      >
        {props.value}
      </dd>
    </div>
  );
}
