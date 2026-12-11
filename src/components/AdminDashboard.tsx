import {
  ArrowClockwiseIcon,
  ArrowSquareOutIcon,
  BuildingsIcon,
  CheckIcon,
  ClockCounterClockwiseIcon,
  CopyIcon,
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
import { claimableLovelace, creationFeeLovelace, formatAda, type ViewStream } from "../lib/app/model";
import { useProtocolActivity } from "../lib/app/useProtocolActivity";
import { config } from "../lib/cardano/config";
import type { ProtocolEvent } from "../lib/cardano/activity";

const ghostButton =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40";

const tabBase =
  "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

const inputClass =
  "min-h-9 w-36 rounded-lg border border-line bg-surface px-2 py-1 text-xs text-ink placeholder:text-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
});

const formatTime = (ms: number): string => (ms > 0 ? dateFormat.format(new Date(ms)) : "—");

const ACTION_LABEL = {
  create: { label: "Apertura", className: "border-money/30 bg-money/10 text-money" },
  claim: { label: "Cobro", className: "border-accent/40 bg-accent/10 text-accent" },
  cancel: { label: "Cierre", className: "border-warn/40 bg-warn/10 text-warn" },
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
}) {
  const [tab, setTab] = useState<Tab>("companies");
  const [aliases, setAliases] = useState<Aliases>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  useEffect(() => {
    setAliases(listAliases());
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
  );

  const commitAlias = (): void => {
    if (!editing) return;
    setAliases(saveAlias(editing.pkh, editing.value));
    setEditing(null);
    setNotice("Alias guardado en este navegador.");
    window.setTimeout(() => setNotice(null), 2500);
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
    props.paused === null ? "Desconocida" : props.paused ? "Pausado" : "Activo";

  const aliasControl = (pkh: string) =>
    editing?.pkh === pkh ? (
      <span className="inline-flex items-center gap-1">
        <input
          className={inputClass}
          value={editing.value}
          onChange={(event) => setEditing({ pkh, value: event.target.value })}
          placeholder="Nombre"
          aria-label={`Alias para ${shortPkh(pkh)}`}
          autoFocus
        />
        <button type="button" className={ghostButton} onClick={commitAlias} aria-label="Guardar alias">
          <CheckIcon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={ghostButton}
          onClick={() => setEditing(null)}
          aria-label="Cancelar alias"
        >
          <XIcon size={14} aria-hidden="true" />
        </button>
      </span>
    ) : (
      <button
        type="button"
        className={ghostButton}
        onClick={() => setEditing({ pkh, value: aliases[pkh] ?? "" })}
        aria-label={`Editar alias de ${shortPkh(pkh)}`}
      >
        <PencilSimpleIcon size={14} aria-hidden="true" />
      </button>
    );

  return (
    <section className="mt-8" aria-labelledby="admin-dashboard-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="admin-dashboard-title" className="text-lg font-semibold text-ink">
            Administración
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted text-pretty">
            Empresas y trabajadores derivados de las streams en el script. Los alias se guardan
            solo en este navegador.
          </p>
        </div>
        <button type="button" className={ghostButton} onClick={() => void props.onRefresh()}>
          <ArrowClockwiseIcon size={14} aria-hidden="true" />
          Actualizar
        </button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard label="Empresas" value={String(protocol.companies)} />
        <SummaryCard label="Trabajadores" value={String(protocol.workers)} />
        <SummaryCard label="Streams activas" value={String(protocol.active)} />
        <SummaryCard
          label="Pausa"
          value={pauseLabel}
          tone={props.paused === null ? undefined : props.paused ? "warn" : "money"}
        />
        <SummaryCard label="Bloqueado" value={`${formatAda(protocol.total)} ADA`} />
        <SummaryCard label="A cobrar ahora" value={`${formatAda(claimable)} ADA`} tone="money" />
        <SummaryCard label="Cobrado" value={`${formatAda(protocol.withdrawn)} ADA`} />
        <SummaryCard label="Comisión de creación" value={`${formatAda(commission)} ADA`} />
      </div>

      <div
        role="tablist"
        aria-label="Vistas de administración"
        className="mt-4 flex gap-2 overflow-x-auto pb-1"
      >
        <TabButton active={tab === "companies"} onClick={() => setTab("companies")}>
          <BuildingsIcon size={16} aria-hidden="true" />
          Empresas ({companies.length})
        </TabButton>
        <TabButton active={tab === "workers"} onClick={() => setTab("workers")}>
          <UsersIcon size={16} aria-hidden="true" />
          Trabajadores ({protocol.workers})
        </TabButton>
        <TabButton active={tab === "activity"} onClick={() => setTab("activity")}>
          <ClockCounterClockwiseIcon size={16} aria-hidden="true" />
          Actividad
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
          El protocolo está pausado: no se pueden cobrar streams nuevas.
        </p>
      ) : null}

      <div className="mt-4">
        {tab === "companies" ? (
          <div role="tabpanel" aria-label="Empresas" className="space-y-3">
            {companies.length === 0 ? (
              <EmptyState>No hay empresas con streams en el script.</EmptyState>
            ) : (
              companies.map((company) => (
                <CompanyCard
                  key={company.pkh}
                  company={company}
                  streams={props.streams}
                  aliases={aliases}
                  expanded={expanded === company.pkh}
                  onToggle={() =>
                    setExpanded(expanded === company.pkh ? null : company.pkh)
                  }
                  aliasControl={aliasControl}
                />
              ))
            )}
          </div>
        ) : null}

        {tab === "workers" ? (
          <div role="tabpanel" aria-label="Trabajadores por empresa" className="space-y-3">
            {companies.length === 0 ? (
              <EmptyState>No hay trabajadores para mostrar todavía.</EmptyState>
            ) : (
              companies.map((company) => (
                <article key={company.pkh} className="neon-frame rounded-2xl p-4">
                  <header className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-faint">Empresa</p>
                      <p className="mt-0.5 flex items-center gap-2 text-sm font-semibold text-ink">
                        <span className="truncate">{labelFor(company.pkh, aliases)}</span>
                        {aliasControl(company.pkh)}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-faint">{company.pkh}</p>
                    </div>
                    <p className="text-xs text-faint">
                      {company.workers} trabajador{company.workers === 1 ? "" : "es"} ·{" "}
                      {company.streams} stream{company.streams === 1 ? "" : "s"}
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
                  <h3 className="text-sm font-semibold text-ink">Historial on-chain</h3>
                  <p className="mt-1 text-xs text-faint text-pretty">
                    Transacciones de la dirección actual del script. Los cierres se muestran con
                    los datos que expone la cadena.
                  </p>
                </div>
                <button
                  type="button"
                  className={ghostButton}
                  onClick={activity.refresh}
                  disabled={activity.loading}
                >
                  <ArrowClockwiseIcon size={14} aria-hidden="true" />
                  {activity.loading ? "Cargando…" : "Actualizar"}
                </button>
              </div>

              {activity.error ? (
                <p role="alert" className="mt-3 text-sm text-danger">
                  {activity.error}
                </p>
              ) : null}

              {!activity.loading && activity.events.length === 0 && !activity.error ? (
                <p className="mt-4 text-sm text-faint">Todavía no hay transacciones.</p>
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
                    {activity.loading ? "Cargando…" : "Cargar más"}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <dl className="mt-4 grid gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-xs sm:grid-cols-3">
        <div className="min-w-0">
          <dt className="text-faint">Comisión al abrir</dt>
          <dd className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
            {(config.createFeeBps / 100).toFixed(2).replace(".", ",")} %
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-faint">Tesorería</dt>
          <dd className="mt-0.5 truncate text-muted">{config.treasuryAddress || "sin configurar"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-faint">Dirección del script</dt>
          <dd className="mt-0.5 flex min-w-0 items-center gap-2">
            <code className="min-w-0 truncate text-muted">{props.scriptAddress ?? "sin configurar"}</code>
            {props.scriptAddress ? (
              <button
                type="button"
                className={ghostButton}
                onClick={() => void copyScript()}
                aria-label="Copiar dirección del script"
              >
                <CopyIcon size={14} aria-hidden="true" />
                {copied ? "Copiada" : "Copiar"}
              </button>
            ) : null}
            {copyError ? (
              <span className="text-xs text-danger" role="alert">
                No se pudo copiar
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

function TabButton(props: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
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
  return (
    <p className="neon-frame rounded-2xl p-6 text-sm text-muted">{props.children}</p>
  );
}

function CompanyCard(props: {
  company: CompanySummary;
  streams: ViewStream[];
  aliases: Aliases;
  expanded: boolean;
  onToggle: () => void;
  aliasControl: (pkh: string) => ReactNode;
}) {
  const { company } = props;
  return (
    <article className="neon-frame rounded-2xl p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-faint">Empresa</p>
          <p className="mt-0.5 flex items-center gap-2 text-sm font-semibold text-ink">
            <span className="truncate">{labelFor(company.pkh, props.aliases)}</span>
            {props.aliasControl(company.pkh)}
          </p>
          <p className="mt-0.5 truncate text-xs text-faint">{company.pkh}</p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          <Badge>{company.streams} streams</Badge>
          <Badge>{company.active} activas</Badge>
          <Badge>{company.workers} trabajadores</Badge>
        </div>
      </header>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Stat label="Bloqueado" value={`${formatAda(company.total)} ADA`} />
        <Stat label="Cobrado" value={`${formatAda(company.withdrawn)} ADA`} />
        <Stat label="Desde" value={formatTime(company.start)} />
        <Stat label="Hasta" value={formatTime(company.end)} />
      </dl>

      <button type="button" className={ghostButton + " mt-4"} onClick={props.onToggle}>
        {props.expanded ? "Ocultar trabajadores" : `Ver trabajadores (${company.workers})`}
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
  if (props.workers.length === 0) {
    return <p className="mt-4 text-sm text-faint">Sin trabajadores.</p>;
  }
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[42rem] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-faint">
            <th className="py-2 pr-3 font-medium">Trabajador</th>
            <th className="py-2 pr-3 font-medium">Streams</th>
            <th className="py-2 pr-3 font-medium">Activas</th>
            <th className="py-2 pr-3 font-medium">Total</th>
            <th className="py-2 pr-3 font-medium">Cobrado</th>
            <th className="py-2 font-medium">Termina</th>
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
              <td className="py-2 pr-3 tabular-nums text-ink">{formatAda(worker.total)}</td>
              <td className="py-2 pr-3 tabular-nums text-ink">{formatAda(worker.withdrawn)}</td>
              <td className="py-2 tabular-nums text-muted">{formatTime(worker.end)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ActivityTable(props: { events: ProtocolEvent[]; aliases: Aliases }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[54rem] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-faint">
            <th className="py-2 pr-3 font-medium">Fecha</th>
            <th className="py-2 pr-3 font-medium">Acción</th>
            <th className="py-2 pr-3 font-medium">Empresa</th>
            <th className="py-2 pr-3 font-medium">Trabajador</th>
            <th className="py-2 pr-3 font-medium">Total</th>
            <th className="py-2 pr-3 font-medium">Acumulado</th>
            <th className="py-2 pr-3 font-medium">Restante</th>
            <th className="py-2 pr-3 font-medium">Fee</th>
            <th className="py-2 font-medium">Tx</th>
          </tr>
        </thead>
        <tbody>
          {props.events.map((event) => {
            const action = ACTION_LABEL[event.action];
            return (
              <tr key={event.txHash} className="border-b border-line/60 last:border-0">
                <td className="whitespace-nowrap py-2 pr-3 text-xs text-muted">
                  {formatTime(event.time)}
                </td>
                <td className="py-2 pr-3">
                  <span className={"inline-flex rounded-full border px-2 py-0.5 text-xs " + action.className}>
                    {action.label}
                  </span>
                </td>
                <td className="py-2 pr-3 text-xs text-ink">
                  {event.sender ? labelFor(event.sender, props.aliases) : "—"}
                </td>
                <td className="py-2 pr-3 text-xs text-ink">
                  {event.recipient ? labelFor(event.recipient, props.aliases) : "—"}
                </td>
                <td className="py-2 pr-3 tabular-nums text-xs text-ink">
                  {event.total > 0 ? `${formatAda(event.total)} ADA` : "—"}
                </td>
                <td className="py-2 pr-3 tabular-nums text-xs text-ink">
                  {event.action === "cancel" ? "—" : `${formatAda(event.withdrawn)} ADA`}
                </td>
                <td className="py-2 pr-3 tabular-nums text-xs text-ink">
                  {event.action === "cancel" ? "—" : `${formatAda(event.remaining)} ADA`}
                </td>
                <td className="py-2 pr-3 tabular-nums text-xs text-muted">
                  {event.fee > 0 ? `${formatAda(event.fee)} ADA` : "—"}
                </td>
                <td className="py-2">
                  <a
                    href={`https://preprod.cardanoscan.io/transaction/${event.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                    aria-label={`Ver transacción ${event.txHash} en Cardanoscan`}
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
