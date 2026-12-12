import { useMemo } from "react";
import { deserializeAddress } from "@meshsdk/core";

import { claimableLovelace, formatAda, formatDuration, type ViewStream } from "../lib/app/model";
import { teamTotals, type TeamMember } from "../lib/app/team";
import { useI18n } from "../i18n/context";
import { teamCopy } from "../i18n/team";

const pkhOf = (address: string): string => {
  try {
    return deserializeAddress(address).pubKeyHash ?? "";
  } catch {
    return "";
  }
};

export default function CompanyOverview(props: {
  members: TeamMember[];
  streams: ViewStream[];
  now: number;
}) {
  const { locale } = useI18n();
  const copy = teamCopy[locale];

  const metrics = useMemo(() => {
    const active = props.streams.filter((stream) => stream.status === "active");
    const totals = teamTotals(props.members);
    const locked = active.reduce(
      (total, stream) => total + Math.max(stream.total - stream.withdrawn, 0),
      0,
    );
    const accrued = active.reduce(
      (total, stream) => total + claimableLovelace(stream, props.now),
      0,
    );
    const paid = props.streams.reduce((total, stream) => total + stream.withdrawn, 0);
    const recipients = new Set(active.map((stream) => stream.recipient));
    const withStream = props.members.filter((member) =>
      recipients.has(pkhOf(member.address)),
    ).length;
    const nextEnd = active.length > 0 ? Math.min(...active.map((stream) => stream.end)) : null;
    return {
      team: props.members.length,
      monthly: totals.monthlyLovelace,
      active: active.length,
      locked,
      accrued,
      paid,
      withStream,
      idle: props.members.length - withStream,
      nextEnd,
    };
  }, [props.members, props.streams, props.now]);

  return (
    <section className="mt-6" aria-labelledby="company-overview-title">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="company-overview-title" className="text-lg font-semibold text-ink">
            {copy.overview.title}
          </h2>
          <p className="mt-1 text-sm text-muted">{copy.overview.body}</p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label={copy.overview.team} value={String(metrics.team)} />
        <Metric
          label={copy.overview.monthlyPayroll}
          value={`${formatAda(metrics.monthly, locale)} ${copy.ada}`}
          tone="money"
        />
        <Metric label={copy.overview.activeStreams} value={String(metrics.active)} />
        <Metric
          label={copy.overview.locked}
          value={`${formatAda(metrics.locked, locale)} ${copy.ada}`}
        />
        <Metric
          label={copy.overview.accrued}
          value={`${formatAda(metrics.accrued, locale)} ${copy.ada}`}
        />
        <Metric
          label={copy.overview.paid}
          value={`${formatAda(metrics.paid, locale)} ${copy.ada}`}
        />
        <Metric
          label={copy.overview.coverage}
          value={copy.overview.coverageValue(metrics.withStream, metrics.team)}
          hint={copy.overview.idle(metrics.idle)}
        />
        <Metric
          label={copy.overview.nextClose}
          value={
            metrics.nextEnd !== null
              ? copy.overview.nextCloseValue(formatDuration(metrics.nextEnd - props.now, locale))
              : "—"
          }
        />
      </dl>
    </section>
  );
}

function Metric(props: { label: string; value: string; hint?: string; tone?: "money" }) {
  return (
    <div className="neon-frame rounded-2xl p-4">
      <dt className="text-xs text-faint">{props.label}</dt>
      <dd
        className={
          "mt-1 text-xl font-semibold tabular-nums " +
          (props.tone === "money" ? "text-money" : "text-ink")
        }
      >
        {props.value}
      </dd>
      {props.hint ? <p className="mt-1 text-[11px] text-faint">{props.hint}</p> : null}
    </div>
  );
}
