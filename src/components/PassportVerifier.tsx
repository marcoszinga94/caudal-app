import "../lib/polyfills";

import {
  ArrowSquareOutIcon,
  CheckCircleIcon,
  FingerprintIcon,
  ShieldCheckIcon,
  WarningCircleIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { useState } from "react";

import { shortPkh } from "../lib/app/admin";
import { formatAda } from "../lib/app/model";
import { config } from "../lib/cardano/config";
import { explorerTxUrl } from "../lib/cardano/explorer";
import { fetchPayrollHistory } from "../lib/cardano/payroll";
import { streamScript } from "../lib/cardano/scripts";
import {
  comparePassportToStreams,
  parsePassportEnvelope,
  verifyPassportEnvelope,
} from "../lib/passport/verify";
import type {
  PassportChainCheck,
  PassportEnvelope,
  PassportMetrics,
  PassportVerification,
} from "../lib/passport/types";
import { intlLocale } from "../i18n";
import type { Locale } from "../i18n";
import { passportCopy, type PassportCopy } from "../i18n/passport";

const primaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-money px-4 py-2 text-sm font-semibold text-void transition duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-void disabled:cursor-not-allowed disabled:opacity-40";

const ghostButton =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-muted transition hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40";

const LOVELACE_KEYS = new Set<keyof PassportMetrics>([
  "earnedLovelace",
  "settledLovelace",
  "claimableLovelace",
  "contractedLovelace",
  "averageMonthlyLovelace",
]);

const dateFormats = new Map<string, Intl.DateTimeFormat>();

const dateFormat = (locale: Locale): Intl.DateTimeFormat => {
  const tag = intlLocale[locale];
  let formatter = dateFormats.get(tag);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short" });
    dateFormats.set(tag, formatter);
  }
  return formatter;
};

const formatDate = (value: string | null, locale: Locale): string =>
  value ? dateFormat(locale).format(new Date(value)) : "—";

type Result = {
  envelope: PassportEnvelope;
  verification: PassportVerification;
  chain: PassportChainCheck | null;
};

export default function PassportVerifier(props: { locale: Locale }) {
  const { locale } = props;
  const copy = passportCopy[locale];
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  const verify = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setResult(null);
    setShowRaw(false);
    try {
      const envelope = parsePassportEnvelope(input);
      let expected: {
        network: "preprod" | "mainnet";
        scriptAddress: string;
        receiptPolicy: string;
      };
      try {
        const script = streamScript();
        expected = {
          network: config.network,
          scriptAddress: script.address,
          receiptPolicy: script.nftPolicyId,
        };
      } catch {
        setError(
          locale === "es"
            ? "Esta app no tiene configurado el script de streams; no se puede comprobar el vínculo."
            : "This app has no stream script configured; the binding cannot be checked.",
        );
        return;
      }

      const verification = await verifyPassportEnvelope(envelope, expected);
      const bound =
        verification.binding.network &&
        verification.binding.script &&
        verification.binding.policy &&
        verification.binding.worker;

      let chain: PassportChainCheck | null = null;
      if (verification.signature === "valid" && bound) {
        try {
          const snapshotAt = Date.parse(envelope.payload.snapshotAt);
          const history = await fetchPayrollHistory(
            expected.scriptAddress,
            expected.receiptPolicy,
            envelope.payload.worker.pkh,
            snapshotAt,
          );
          chain = comparePassportToStreams(envelope.payload, history.streams);
        } catch (err) {
          chain = {
            status: "unavailable",
            recomputed: null,
            mismatches: [],
            error: err instanceof Error ? err.message : String(err),
          };
        }
      }

      setResult({ envelope, verification, chain });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const clear = (): void => {
    setInput("");
    setError(null);
    setResult(null);
    setShowRaw(false);
  };

  const metrics = result?.envelope.payload.metrics ?? null;

  return (
    <section className="neon-frame rounded-3xl p-6 sm:p-8" aria-labelledby="verifier-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-widest text-neon uppercase">
            <FingerprintIcon size={14} aria-hidden="true" />
            {copy.page.eyebrow}
          </p>
          <h2 id="verifier-title" className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            {copy.verifier.title}
          </h2>
          <p className="mt-2 text-sm text-muted text-pretty">{copy.verifier.body}</p>
        </div>
        <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
          {copy.labels.network}: {config.network}
        </span>
      </div>

      <label className="mt-5 block">
        <span className="sr-only">{copy.verifier.title}</span>
        <textarea
          className="min-h-48 w-full resize-y rounded-2xl border border-line bg-void/50 p-4 font-mono text-xs leading-relaxed text-ink placeholder:text-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          placeholder={copy.verifier.placeholder}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          spellCheck={false}
        />
      </label>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={primaryButton}
          onClick={() => void verify()}
          disabled={busy || input.trim().length === 0}
        >
          <ShieldCheckIcon size={16} aria-hidden="true" />
          {busy ? copy.verifier.verifying : copy.verifier.verify}
        </button>
        <button type="button" className={ghostButton} onClick={clear} disabled={busy}>
          {copy.verifier.clear}
        </button>
      </div>

      {error ? (
        <div
          className="mt-4 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
          role="alert"
        >
          <p className="font-semibold">{copy.verifier.invalid}</p>
          <p className="mt-1 text-xs opacity-90">{error}</p>
        </div>
      ) : null}

      {result ? (
        <div className="mt-6 space-y-5" aria-live="polite">
          <div className="grid gap-3 sm:grid-cols-3">
            <CheckBadge
              label={copy.verifier.signature}
              value={
                result.verification.signature === "valid"
                  ? copy.verifier.valid
                  : copy.verifier.invalidLabel
              }
              tone={result.verification.signature === "valid" ? "ok" : "bad"}
            />
            <CheckBadge
              label={copy.verifier.binding}
              value={
                bindTone(result.verification) === "ok"
                  ? copy.verifier.valid
                  : copy.verifier.invalidLabel
              }
              tone={bindTone(result.verification)}
            />
            <CheckBadge
              label={copy.verifier.chain}
              value={chainLabel(result.chain, copy.verifier)}
              tone={chainTone(result.chain)}
            />
          </div>

          {result.verification.errors.length > 0 ? (
            <div className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
              <p className="font-semibold">{copy.verifier.errorsTitle}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
                {result.verification.errors.map((code) => (
                  <li key={code}>{copy.verifier.errorCodes[code] ?? code}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {result.chain?.status === "mismatch" ? (
            <div className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
              <p className="font-semibold">{copy.verifier.mismatchesTitle}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
                {result.chain.mismatches.map((key) => (
                  <li key={key}>{metricLabel(key, copy)}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {result.chain?.status === "unavailable" ? (
            <p className="rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
              {copy.verifier.noChain}
            </p>
          ) : null}

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {metrics
              ? metricEntries(metrics, copy, locale).map((entry) => (
                  <div key={entry.key} className="rounded-xl border border-line bg-surface-2 p-3">
                    <dt className="text-[11px] text-faint">{entry.label}</dt>
                    <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">
                      {entry.value}
                    </dd>
                  </div>
                ))
              : null}
          </dl>

          <div className="grid gap-2 rounded-xl border border-line bg-surface-2 p-3 text-xs text-muted sm:grid-cols-2">
            <p>
              <span className="text-faint">{copy.labels.worker}: </span>
              <span className="font-mono">{shortPkh(result.envelope.payload.worker.pkh)}</span>
            </p>
            <p>
              <span className="text-faint">{copy.labels.snapshot}: </span>
              {formatDate(result.envelope.payload.snapshotAt, locale)}
            </p>
            <p className="truncate">
              <span className="text-faint">{copy.labels.script}: </span>
              <span className="font-mono">
                {shortPkh(result.envelope.payload.protocol.scriptAddress)}
              </span>
            </p>
            <p className="truncate">
              <span className="text-faint">{copy.labels.policy}: </span>
              <span className="font-mono">
                {shortPkh(result.envelope.payload.protocol.receiptPolicy)}
              </span>
            </p>
          </div>

          {result.envelope.payload.streams && result.envelope.payload.streams.length > 0 ? (
            <details className="rounded-xl border border-line bg-surface-2 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                {copy.labels.streams} ({result.envelope.payload.streams.length})
              </summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[36rem] text-left text-xs">
                  <thead className="text-faint">
                    <tr>
                      <th className="py-1 pr-3 font-medium">{copy.labels.receipt}</th>
                      <th className="py-1 pr-3 font-medium">{copy.labels.sender}</th>
                      <th className="py-1 pr-3 font-medium">{copy.labels.status}</th>
                      <th className="py-1 pr-3 text-right font-medium">{copy.labels.total}</th>
                      <th className="py-1 text-right font-medium">{copy.labels.earned}</th>
                    </tr>
                  </thead>
                  <tbody className="text-muted">
                    {result.envelope.payload.streams.map((stream, index) => (
                      <tr
                        key={`${stream.seedTx}#${stream.seedIndex}#${index}`}
                        className="border-t border-line/60"
                      >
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
                        <td className="py-1.5 text-right tabular-nums">
                          {formatAda(stream.earnedLovelace, locale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ) : null}

          {result.envelope.payload.sources.length > 0 ? (
            <details className="rounded-xl border border-line bg-surface-2 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                {copy.verifier.sources} ({result.envelope.payload.sources.length})
              </summary>
              <ul className="mt-2 grid gap-1 text-[11px]">
                {result.envelope.payload.sources.map((source) => (
                  <li key={source}>
                    <a
                      className="inline-flex items-center gap-1 font-mono text-accent underline underline-offset-4 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      href={explorerTxUrl(source)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {source.slice(0, 20)}…
                      <ArrowSquareOutIcon size={10} aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          <div>
            <button
              type="button"
              className={ghostButton}
              onClick={() => setShowRaw((value) => !value)}
            >
              {showRaw ? copy.verifier.hideRaw : copy.verifier.showRaw}
            </button>
            {showRaw ? (
              <pre className="mt-2 max-h-72 overflow-auto rounded-xl bg-void/60 p-3 text-[11px] leading-relaxed text-faint">
                {JSON.stringify(result.envelope, null, 2)}
              </pre>
            ) : null}
          </div>

          <p className="text-xs text-faint text-pretty">{copy.verifier.privacyNote}</p>
        </div>
      ) : null}
    </section>
  );
}

const bindTone = (verification: PassportVerification): "ok" | "bad" =>
  verification.binding.network &&
  verification.binding.script &&
  verification.binding.policy &&
  verification.binding.worker
    ? "ok"
    : "bad";

const chainTone = (chain: PassportChainCheck | null): "ok" | "bad" | "warn" => {
  if (!chain) return "warn";
  if (chain.status === "match") return "ok";
  if (chain.status === "mismatch") return "bad";
  return "warn";
};

const chainLabel = (chain: PassportChainCheck | null, copy: PassportCopy["verifier"]): string => {
  if (!chain) return copy.notChecked;
  if (chain.status === "match") return copy.match;
  if (chain.status === "mismatch") return copy.mismatch;
  return copy.unavailable;
};

function CheckBadge(props: { label: string; value: string; tone: "ok" | "bad" | "warn" }) {
  const Icon =
    props.tone === "ok" ? CheckCircleIcon : props.tone === "bad" ? XCircleIcon : WarningCircleIcon;
  const classes =
    props.tone === "ok"
      ? "border-money/30 bg-money/10 text-money"
      : props.tone === "bad"
        ? "border-danger/40 bg-danger/10 text-danger"
        : "border-warn/40 bg-warn/10 text-warn";
  return (
    <div className={"flex items-center gap-2 rounded-xl border px-3 py-2 " + classes}>
      <Icon size={18} aria-hidden="true" />
      <div>
        <p className="text-[11px] opacity-80">{props.label}</p>
        <p className="text-sm font-semibold">{props.value}</p>
      </div>
    </div>
  );
}

function metricLabel(key: keyof PassportMetrics, copy: PassportCopy): string {
  const labels: Record<keyof PassportMetrics, string> = {
    earnedLovelace: copy.labels.earned,
    settledLovelace: copy.labels.settled,
    claimableLovelace: copy.labels.claimable,
    contractedLovelace: copy.labels.contracted,
    streams: copy.labels.streams,
    activeStreams: copy.labels.activeStreams,
    closedStreams: copy.labels.closedStreams,
    employers: copy.labels.employers,
    firstPayroll: copy.labels.firstPayroll,
    lastPayroll: copy.labels.lastPayroll,
    daysCovered: copy.labels.days,
    averageMonthlyLovelace: copy.labels.avgMonthly,
  };
  return labels[key];
}

function metricEntries(
  metrics: PassportMetrics,
  copy: PassportCopy,
  locale: Locale,
): Array<{ key: keyof PassportMetrics; label: string; value: string }> {
  return (Object.keys(metrics) as Array<keyof PassportMetrics>).map((key) => {
    const raw = metrics[key];
    let value: string;
    if (LOVELACE_KEYS.has(key)) {
      value = `${formatAda(Number(raw), locale)} ${copy.labels.ada}`;
    } else if (key === "firstPayroll" || key === "lastPayroll") {
      value = formatDate(typeof raw === "string" ? raw : null, locale);
    } else {
      value = String(raw);
    }
    return { key, label: metricLabel(key, copy), value };
  });
}
