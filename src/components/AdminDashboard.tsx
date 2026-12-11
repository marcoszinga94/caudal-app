import {
  ArrowClockwiseIcon,
  ArrowSquareOutIcon,
  BuildingsIcon,
  CheckIcon,
  ClockCounterClockwiseIcon,
  CopyIcon,
  DownloadSimpleIcon,
  PencilSimpleIcon,
  UsersIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import {
  labelFor,
  listAliases,
  saveAlias,
  shortPkh,
  summarizeCompanies,
  summarizeProtocol,
  summarizeWorkers,
  type Aliases,
  type CompanySummary,
  type WorkerSummary,
} from "../lib/app/admin";
import {
  claimableLovelace,
  creationFeeLovelace,
  formatAda,
  type ViewStream,
} from "../lib/app/model";
import {
  cloudAliasStatus,
  listCloudAliases,
  saveCloudAlias,
  type CloudAliasStatus,
} from "../lib/app/cloud";
import { activityCsv, companiesCsv, csvFilename, downloadCsv, workersCsv } from "../lib/app/csv";
import { useProtocolActivity } from "../lib/app/useProtocolActivity";
import { config } from "../lib/cardano/config";
import { explorerTxUrl } from "../lib/cardano/explorer";
import type { ProtocolEvent } from "../lib/cardano/activity";
import type { Session } from "../lib/app/session";
import ProtocolSettingsPanel from "./ProtocolSettingsPanel";
import type { Locale } from "../i18n";
import { useI18n } from "../i18n/context";

const ghostButton =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40";

const tabBase =
  "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

const inputClass =
  "min-h-9 w-36 rounded-lg border border-line bg-surface px-2 py-1 text-xs text-ink placeholder:text-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

const dateFormats = new Map<string, Intl.DateTimeFormat>();

const dateFormatFor = (locale: Locale): Intl.DateTimeFormat => {
  const tag = locale === "es" ? "es-AR" : "en-US";
  let formatter = dateFormats.get(tag);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(tag, { dateStyle: "short", timeStyle: "short" });
    dateFormats.set(tag, formatter);
  }
  return formatter;
};

const formatTime = (ms: number, locale: Locale): string =>
  ms > 0 ? dateFormatFor(locale).format(new Date(ms)) : "—";

const ACTION_CLASS = {
  create: "border-money/30 bg-money/10 text-money",
  claim: "border-accent/40 bg-accent/10 text-accent",
  cancel: "border-warn/40 bg-warn/10 text-warn",
} as const;

type Tab = "companies" | "workers" | "activity";

type Editing = { pkh: string; value: string } | null;

export default function AdminDashboard(props: {
  streams: ViewStream[];
  now?: number;
  scriptAddress: string | null;
  nftPolicyId?: string | null;
  paused: boolean | null;
  onRefresh: () => Promise<void>;
  session?: Session | null;
}) {
  const { locale, t } = useI18n();
  const [tab, setTab] = useState<Tab>("companies");
  const [aliases, setAliases] = useState<Aliases>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudAliasStatus>("disabled");
  const [sharedAliases, setSharedAliases] = useState(false);
  const [syncingAliases, setSyncingAliases] = useState(false);

  useEffect(() => {
    setAliases(listAliases());
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const status = await cloudAliasStatus();
      if (cancelled) return;
      setCloudStatus(status);
      if (status !== "ready") return;
      const cloud = await listCloudAliases();
      if (cancelled || Object.keys(cloud).length === 0) return;
      setAliases((prev) => ({ ...prev, ...cloud }));
      setSharedAliases(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const now = props.now ?? Date.now();
  const companies = useMemo(() => summarizeCompanies(props.streams), [props.streams]);
  const protocol = useMemo(() => summarizeProtocol(props.streams), [props.streams]);
  const claimable = useMemo(
    () => props.streams.reduce((sum, stream) => sum + claimableLovelace(stream, now), 0),
    [props.streams, now],
  );
  const commission = useMemo(
    () =>
      props.streams.reduce(
        (sum, stream) => sum + creationFeeLovelace(stream.total, config.createFeeBps),
        0,
      ),
    [props.streams],
  );

  const activity = useProtocolActivity(
    props.scriptAddress,
    props.nftPolicyId ?? null,
    tab === "activity",
    locale,
  );

  const commitAlias = (): void => {
    if (!editing) return;
    setAliases(saveAlias(editing.pkh, editing.value));
    if (sharedAliases) {
      void saveCloudAlias(editing.pkh, editing.value).then((ok) => {
        if (!ok) setSharedAliases(false);
      });
    }
    setEditing(null);
    setNotice(t.admin.aliasSaved);
    window.setTimeout(() => setNotice(null), 2500);
  };

  const shareAliases = async (): Promise<void> => {
    if (cloudStatus !== "ready") return;
    setSyncingAliases(true);
    try {
      const results = await Promise.all(
        Object.entries(aliases).map(([pkh, label]) => saveCloudAlias(pkh, label)),
      );
      setSharedAliases(results.every(Boolean));
    } finally {
      setSyncingAliases(false);
    }
  };

  const copyScript = async (): Promise<void> => {
    if (!props.scriptAddress) return;
    try {
      await navigator.clipboard.writeText(props.scriptAddress);
      setCopied(true);
      setCopyError(false);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Sin permiso de portapapeles: la dirección queda seleccionable igual.
      setCopyError(true);
      window.setTimeout(() => setCopyError(false), 2500);
    }
  };

  const pauseLabel =
    props.paused === null ? t.admin.unknown : props.paused ? t.admin.paused : t.admin.active;

  const exportDisabled =
    tab === "activity" ? activity.loading || activity.events.length === 0 : companies.length === 0;

  const exportCurrent = (): void => {
    if (tab === "companies") {
      downloadCsv(csvFilename("companies"), companiesCsv(companies, aliases, locale));
      return;
    }
    if (tab === "workers") {
      const rows = companies.flatMap((company) =>
        summarizeWorkers(props.streams, company.pkh).map((worker) => ({ company, worker })),
      );
      downloadCsv(csvFilename("workers"), workersCsv(rows, aliases, locale));
      return;
    }
    downloadCsv(csvFilename("activity"), activityCsv(activity.events, aliases, locale));
  };

  const aliasControl = (pkh: string) =>
    editing?.pkh === pkh ? (
      <span className="inline-flex items-center gap-1">
        <input
          className={inputClass}
          value={editing.value}
          onChange={(event) => setEditing({ pkh, value: event.target.value })}
          placeholder={t.admin.aliasPlaceholder}
          aria-label={t.admin.aliasFor(shortPkh(pkh))}
          autoFocus
        />
        <button
          type="button"
          className={ghostButton}
          onClick={commitAlias}
          aria-label={t.admin.aliasSave}
        >
          <CheckIcon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={ghostButton}
          onClick={() => setEditing(null)}
          aria-label={t.admin.aliasCancel}
        >
          <XIcon size={14} aria-hidden="true" />
        </button>
      </span>
    ) : (
      <button
        type="button"
        className={ghostButton}
        onClick={() => setEditing({ pkh, value: aliases[pkh] ?? "" })}
        aria-label={t.admin.aliasEdit(shortPkh(pkh))}
      >
        <PencilSimpleIcon size={14} aria-hidden="true" />
      </button>
    );

  return (
    <section className="mt-8" aria-labelledby="admin-dashboard-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="admin-dashboard-title" className="text-lg font-semibold text-ink">
            {t.admin.title}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted text-pretty">{t.admin.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={ghostButton}
            onClick={exportCurrent}
            disabled={exportDisabled}
          >
            <DownloadSimpleIcon size={14} aria-hidden="true" />
            {t.admin.exportCsv}
          </button>
          <button type="button" className={ghostButton} onClick={() => void props.onRefresh()}>
            <ArrowClockwiseIcon size={14} aria-hidden="true" />
            {t.admin.refresh}
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard label={t.admin.companies} value={String(protocol.companies)} />
        <SummaryCard label={t.admin.workers} value={String(protocol.workers)} />
        <SummaryCard label={t.admin.activeStreams} value={String(protocol.active)} />
        <SummaryCard
          label={t.admin.pause}
          value={pauseLabel}
          tone={props.paused === null ? undefined : props.paused ? "warn" : "money"}
        />
        <SummaryCard label={t.admin.locked} value={`${formatAda(protocol.total, locale)} ADA`} />
        <SummaryCard
          label={t.admin.claimableNow}
          value={`${formatAda(claimable, locale)} ADA`}
          tone="money"
        />
        <SummaryCard
          label={t.admin.claimed}
          value={`${formatAda(protocol.withdrawn, locale)} ADA`}
        />
        <SummaryCard label={t.admin.creationFee} value={`${formatAda(commission, locale)} ADA`} />
      </div>

      {props.session ? (
        <ProtocolSettingsPanel session={props.session} onRefresh={props.onRefresh} />
      ) : null}

      {cloudStatus === "ready" ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {sharedAliases ? (
            <span className="rounded-full border border-money/30 bg-money/10 px-3 py-1 text-money">
              {t.admin.aliasesShared}
            </span>
          ) : (
            <button
              type="button"
              className={ghostButton}
              onClick={() => void shareAliases()}
              disabled={syncingAliases || Object.keys(aliases).length === 0}
            >
              {syncingAliases ? t.admin.aliasesSyncing : t.admin.aliasesShare}
            </button>
          )}
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label={t.admin.viewsAria}
        className="mt-4 flex gap-2 overflow-x-auto pb-1"
      >
        <TabButton active={tab === "companies"} onClick={() => setTab("companies")}>
          <BuildingsIcon size={16} aria-hidden="true" />
          {t.admin.tabCompanies(companies.length)}
        </TabButton>
        <TabButton active={tab === "workers"} onClick={() => setTab("workers")}>
          <UsersIcon size={16} aria-hidden="true" />
          {t.admin.tabWorkers(protocol.workers)}
        </TabButton>
        <TabButton active={tab === "activity"} onClick={() => setTab("activity")}>
          <ClockCounterClockwiseIcon size={16} aria-hidden="true" />
          {t.admin.tabActivity}
        </TabButton>
      </div>

      {notice ? (
        <p
          role="status"
          className="mt-3 rounded-xl border border-money/30 bg-money/10 px-3 py-2 text-xs text-money"
        >
          {notice}
        </p>
      ) : null}

      {props.paused ? (
        <p className="mt-3 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
          {t.admin.pausedNote}
        </p>
      ) : null}

      <div className="mt-4">
        {tab === "companies" ? (
          <div role="tabpanel" aria-label={t.admin.companiesAria} className="space-y-3">
            {companies.length === 0 ? (
              <EmptyState>{t.admin.noCompanies}</EmptyState>
            ) : (
              companies.map((company) => (
                <CompanyCard
                  key={company.pkh}
                  company={company}
                  streams={props.streams}
                  aliases={aliases}
                  expanded={expanded === company.pkh}
                  onToggle={() => setExpanded(expanded === company.pkh ? null : company.pkh)}
                  aliasControl={aliasControl}
                />
              ))
            )}
          </div>
        ) : null}

        {tab === "workers" ? (
          <div role="tabpanel" aria-label={t.admin.workersPanelAria} className="space-y-3">
            {companies.length === 0 ? (
              <EmptyState>{t.admin.noWorkers}</EmptyState>
            ) : (
              companies.map((company) => (
                <article key={company.pkh} className="neon-frame rounded-2xl p-4">
                  <header className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-faint">{t.admin.company}</p>
                      <p className="mt-0.5 flex items-center gap-2 text-sm font-semibold text-ink">
                        <span className="truncate">{labelFor(company.pkh, aliases)}</span>
                        {aliasControl(company.pkh)}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-faint">{company.pkh}</p>
                    </div>
                    <p className="text-xs text-faint">
                      {t.admin.companyCounts(company.workers, company.streams)}
                    </p>
                  </header>
                  <WorkerTable
                    workers={summarizeWorkers(props.streams, company.pkh)}
                    aliases={aliases}
                    aliasControl={aliasControl}
                  />
                </article>
              ))
            )}
          </div>
        ) : null}

        {tab === "activity" ? (
          <div role="tabpanel" aria-label="Actividad on-chain">
            <div className="neon-frame rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink">{t.admin.historyTitle}</h3>
                  <p className="mt-1 text-xs text-faint text-pretty">{t.admin.historyBody}</p>
                </div>
                <button
                  type="button"
                  className={ghostButton}
                  onClick={activity.refresh}
                  disabled={activity.loading}
                >
                  <ArrowClockwiseIcon size={14} aria-hidden="true" />
                  {activity.loading ? t.admin.loading : t.admin.refresh}
                </button>
              </div>

              {activity.error ? (
                <p role="alert" className="mt-3 text-sm text-danger">
                  {activity.error}
                </p>
              ) : null}

              {!activity.loading && activity.events.length === 0 && !activity.error ? (
                <p className="mt-4 text-sm text-faint">{t.admin.noTransactions}</p>
              ) : null}

              {activity.events.length > 0 ? (
                <ActivityTable events={activity.events} aliases={aliases} />
              ) : null}

              {activity.hasMore ? (
                <div className="mt-3">
                  <button
                    type="button"
                    className={ghostButton}
                    onClick={activity.loadMore}
                    disabled={activity.loading}
                  >
                    {activity.loading ? t.admin.loading : t.admin.loadMore}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <dl className="mt-4 grid gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-xs sm:grid-cols-3">
        <div className="min-w-0">
          <dt className="text-faint">{t.admin.openingFee}</dt>
          <dd className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
            {(config.createFeeBps / 100).toFixed(2).replace(".", ",")} %
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-faint">{t.admin.treasury}</dt>
          <dd className="mt-0.5 truncate text-muted">
            {config.treasuryAddress || t.admin.notConfigured}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-faint">{t.admin.scriptAddress}</dt>
          <dd className="mt-0.5 flex min-w-0 items-center gap-2">
            <code className="min-w-0 truncate text-muted">
              {props.scriptAddress ?? t.admin.notConfigured}
            </code>
            {props.scriptAddress ? (
              <button
                type="button"
                className={ghostButton}
                onClick={() => void copyScript()}
                aria-label={t.admin.copyAria}
              >
                <CopyIcon size={14} aria-hidden="true" />
                {copied ? t.admin.copied : t.admin.copy}
              </button>
            ) : null}
            {copyError ? (
              <span className="text-xs text-danger" role="alert">
                {t.admin.copyError}
              </span>
            ) : null}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function SummaryCard(props: { label: string; value: string; tone?: "money" | "warn" }) {
  const color =
    props.tone === "money" ? "text-money" : props.tone === "warn" ? "text-warn" : "text-ink";
  return (
    <div className="neon-frame rounded-2xl p-3">
      <p className="text-xs text-faint">{props.label}</p>
      <p className={"mt-1 text-lg font-semibold tabular-nums " + color}>{props.value}</p>
    </div>
  );
}

function TabButton(props: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={props.active}
      onClick={props.onClick}
      className={
        tabBase +
        " " +
        (props.active
          ? "border-money/40 bg-money/10 text-money"
          : "border-line bg-surface text-muted hover:bg-surface-2")
      }
    >
      {props.children}
    </button>
  );
}

function EmptyState(props: { children: ReactNode }) {
  return <p className="neon-frame rounded-2xl p-6 text-sm text-muted">{props.children}</p>;
}

function CompanyCard(props: {
  company: CompanySummary;
  streams: ViewStream[];
  aliases: Aliases;
  expanded: boolean;
  onToggle: () => void;
  aliasControl: (pkh: string) => ReactNode;
}) {
  const { locale, t } = useI18n();
  const { company } = props;
  return (
    <article className="neon-frame rounded-2xl p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-faint">{t.admin.company}</p>
          <p className="mt-0.5 flex items-center gap-2 text-sm font-semibold text-ink">
            <span className="truncate">{labelFor(company.pkh, props.aliases)}</span>
            {props.aliasControl(company.pkh)}
          </p>
          <p className="mt-0.5 truncate text-xs text-faint">{company.pkh}</p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          <Badge>{t.admin.badgeStreams(company.streams)}</Badge>
          <Badge>{t.admin.badgeActive(company.active)}</Badge>
          <Badge>{t.admin.badgeWorkers(company.workers)}</Badge>
        </div>
      </header>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Stat label={t.admin.locked} value={`${formatAda(company.total, locale)} ADA`} />
        <Stat label={t.admin.claimed} value={`${formatAda(company.withdrawn, locale)} ADA`} />
        <Stat label={t.admin.statFrom} value={formatTime(company.start, locale)} />
        <Stat label={t.admin.statTo} value={formatTime(company.end, locale)} />
      </dl>

      <button type="button" className={ghostButton + " mt-4"} onClick={props.onToggle}>
        {props.expanded ? t.admin.hideWorkers : t.admin.showWorkers(company.workers)}
      </button>

      {props.expanded ? (
        <WorkerTable
          workers={summarizeWorkers(props.streams, company.pkh)}
          aliases={props.aliases}
          aliasControl={props.aliasControl}
        />
      ) : null}
    </article>
  );
}

function WorkerTable(props: {
  workers: WorkerSummary[];
  aliases: Aliases;
  aliasControl: (pkh: string) => ReactNode;
}) {
  const { locale, t } = useI18n();
  if (props.workers.length === 0) {
    return <p className="mt-4 text-sm text-faint">{t.admin.noWorkersTable}</p>;
  }
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[42rem] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-faint">
            <th className="py-2 pr-3 font-medium">{t.admin.tableWorker}</th>
            <th className="py-2 pr-3 font-medium">{t.admin.tableStreams}</th>
            <th className="py-2 pr-3 font-medium">{t.admin.tableActive}</th>
            <th className="py-2 pr-3 font-medium">{t.admin.tableTotal}</th>
            <th className="py-2 pr-3 font-medium">{t.admin.tableClaimed}</th>
            <th className="py-2 font-medium">{t.admin.tableEnds}</th>
          </tr>
        </thead>
        <tbody>
          {props.workers.map((worker) => (
            <tr key={worker.pkh} className="border-b border-line/60 last:border-0">
              <td className="py-2 pr-3">
                <div className="flex items-center gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-ink">{labelFor(worker.pkh, props.aliases)}</p>
                    <p className="truncate text-xs text-faint">{worker.pkh}</p>
                  </div>
                  {props.aliasControl(worker.pkh)}
                </div>
              </td>
              <td className="py-2 pr-3 tabular-nums text-muted">{worker.streams}</td>
              <td className="py-2 pr-3 tabular-nums text-muted">{worker.active}</td>
              <td className="py-2 pr-3 tabular-nums text-ink">{formatAda(worker.total, locale)}</td>
              <td className="py-2 pr-3 tabular-nums text-ink">
                {formatAda(worker.withdrawn, locale)}
              </td>
              <td className="py-2 tabular-nums text-muted">{formatTime(worker.end, locale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ActivityTable(props: { events: ProtocolEvent[]; aliases: Aliases }) {
  const { locale, t } = useI18n();
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[54rem] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-faint">
            <th className="py-2 pr-3 font-medium">{t.admin.tableDate}</th>
            <th className="py-2 pr-3 font-medium">{t.admin.tableAction}</th>
            <th className="py-2 pr-3 font-medium">{t.admin.tableCompany}</th>
            <th className="py-2 pr-3 font-medium">{t.admin.tableEmployee}</th>
            <th className="py-2 pr-3 font-medium">{t.admin.tableTotal}</th>
            <th className="py-2 pr-3 font-medium">{t.admin.tableAccrued}</th>
            <th className="py-2 pr-3 font-medium">{t.admin.tableRemaining}</th>
            <th className="py-2 pr-3 font-medium">{t.admin.tableFee}</th>
            <th className="py-2 font-medium">{t.admin.tableTx}</th>
          </tr>
        </thead>
        <tbody>
          {props.events.map((event) => {
            const actionLabel =
              event.action === "create"
                ? t.admin.actionCreate
                : event.action === "claim"
                  ? t.admin.actionClaim
                  : t.admin.actionCancel;
            return (
              <tr key={event.txHash} className="border-b border-line/60 last:border-0">
                <td className="whitespace-nowrap py-2 pr-3 text-xs text-muted">
                  {formatTime(event.time, locale)}
                </td>
                <td className="py-2 pr-3">
                  <span
                    className={
                      "inline-flex rounded-full border px-2 py-0.5 text-xs " +
                      ACTION_CLASS[event.action]
                    }
                  >
                    {actionLabel}
                  </span>
                </td>
                <td className="py-2 pr-3 text-xs text-ink">
                  {event.sender ? labelFor(event.sender, props.aliases) : "—"}
                </td>
                <td className="py-2 pr-3 text-xs text-ink">
                  {event.recipient ? labelFor(event.recipient, props.aliases) : "—"}
                </td>
                <td className="py-2 pr-3 tabular-nums text-xs text-ink">
                  {event.total > 0 ? `${formatAda(event.total, locale)} ADA` : "—"}
                </td>
                <td className="py-2 pr-3 tabular-nums text-xs text-ink">
                  {event.action === "cancel" ? "—" : `${formatAda(event.withdrawn, locale)} ADA`}
                </td>
                <td className="py-2 pr-3 tabular-nums text-xs text-ink">
                  {event.action === "cancel" ? "—" : `${formatAda(event.remaining, locale)} ADA`}
                </td>
                <td className="py-2 pr-3 tabular-nums text-xs text-muted">
                  {event.fee > 0 ? `${formatAda(event.fee, locale)} ADA` : "—"}
                </td>
                <td className="py-2">
                  <a
                    href={explorerTxUrl(event.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                    aria-label={t.admin.txAria(event.txHash)}
                  >
                    {event.txHash.slice(0, 8)}…
                    <ArrowSquareOutIcon size={12} aria-hidden="true" />
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Badge(props: { children: ReactNode }) {
  return (
    <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-faint">
      {props.children}
    </span>
  );
}

function Stat(props: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-faint">{props.label}</dt>
      <dd className="mt-0.5 tabular-nums text-ink">{props.value}</dd>
    </div>
  );
}
