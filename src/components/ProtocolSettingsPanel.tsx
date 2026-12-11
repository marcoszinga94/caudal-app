import {
  ArrowClockwiseIcon,
  CheckCircleIcon,
  ClockIcon,
  PauseIcon,
  PlayIcon,
} from "@phosphor-icons/react";
import { useEffect, useState } from "react";

import { useI18n } from "../i18n/context";
import type { Session } from "../lib/app/session";
import { useProtocolSettings } from "../lib/app/useProtocolSettings";

const buttonClass =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40";

const copyFor = (locale: "en" | "es") =>
  locale === "es"
    ? {
        title: "Settings del protocolo",
        body: "Pausá o reanudá los cobros. El cambio se propone y se aplica después de la ventana de seguridad.",
        state: "Estado",
        paused: "Pausado",
        active: "Activo",
        unknown: "Sin leer",
        read: "Leer estado",
        reading: "Leyendo…",
        pause: "Pausar",
        resume: "Reanudar",
        apply: "Aplicar",
        applying: "Aplicando…",
        sending: "Enviando…",
        pendingPause: "Propuesta pendiente: pausar",
        pendingResume: "Propuesta pendiente: reanudar",
        applyAt: (time: string) => `Se puede aplicar a las ${time}.`,
        ready: "Lista para aplicar.",
        notConfigured:
          "Falta el deployment de Settings (PUBLIC_SETTINGS_SEED_*). El panel solo puede leer la pausa.",
        notAdmin: "Esta wallet no es la clave de Settings; no puede proponer ni aplicar.",
      }
    : {
        title: "Protocol settings",
        body: "Pause or resume claims. Changes are proposed and applied after the safety window.",
        state: "State",
        paused: "Paused",
        active: "Active",
        unknown: "Not read",
        read: "Read state",
        reading: "Reading…",
        pause: "Pause",
        resume: "Resume",
        apply: "Apply",
        applying: "Applying…",
        sending: "Sending…",
        pendingPause: "Pending proposal: pause",
        pendingResume: "Pending proposal: resume",
        applyAt: (time: string) => `Can be applied at ${time}.`,
        ready: "Ready to apply.",
        notConfigured:
          "Settings deployment is missing (PUBLIC_SETTINGS_SEED_*). The panel can only read the pause flag.",
        notAdmin: "This wallet is not the Settings key; it cannot propose or apply changes.",
      };

export default function ProtocolSettingsPanel(props: {
  session: Session | null;
  onRefresh: () => Promise<void>;
}) {
  const { locale } = useI18n();
  const copy = copyFor(locale);
  const settings = useProtocolSettings(props.session, locale, true);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!settings.pending) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(id);
  }, [settings.pending]);

  const busy = settings.busy !== null;
  const pendingReady = settings.pending ? now >= settings.pending.applyAfter : false;
  const stateLabel =
    settings.paused === null ? copy.unknown : settings.paused ? copy.paused : copy.active;
  const timeLabel = settings.pending
    ? new Intl.DateTimeFormat(locale === "es" ? "es-AR" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(new Date(settings.pending.applyAfter))
    : "";

  const apply = async (): Promise<void> => {
    await settings.apply();
    await props.onRefresh();
  };

  return (
    <section className="neon-frame mt-4 rounded-2xl p-4" aria-labelledby="protocol-settings-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="protocol-settings-title" className="text-sm font-semibold text-ink">
            {copy.title}
          </h3>
          <p className="mt-1 max-w-2xl text-xs text-faint text-pretty">{copy.body}</p>
        </div>
        <button
          type="button"
          className={buttonClass}
          onClick={() => void settings.refresh()}
          disabled={busy}
        >
          <ArrowClockwiseIcon size={14} aria-hidden="true" />
          {settings.busy === "read" ? copy.reading : copy.read}
        </button>
      </div>

      {!settings.configured ? (
        <p className="mt-3 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
          {copy.notConfigured}
        </p>
      ) : !settings.canAdmin ? (
        <p className="mt-3 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
          {copy.notAdmin}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted">
          {copy.state}: <strong className="text-ink">{stateLabel}</strong>
        </span>
        {settings.pending ? (
          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 rounded-full border border-warn/40 bg-warn/10 px-3 py-1 text-xs text-warn"
          >
            <ClockIcon size={14} aria-hidden="true" />
            {settings.pending.paused ? copy.pendingPause : copy.pendingResume} ·{" "}
            {pendingReady ? copy.ready : copy.applyAt(timeLabel)}
          </span>
        ) : null}
      </div>

      {settings.error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {settings.error}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {settings.pending ? (
          <button
            type="button"
            className={buttonClass}
            onClick={() => void apply()}
            disabled={!pendingReady || busy}
          >
            <CheckCircleIcon size={14} aria-hidden="true" />
            {settings.busy === "apply" ? copy.applying : copy.apply}
          </button>
        ) : (
          <button
            type="button"
            className={buttonClass}
            onClick={() => void settings.propose(!settings.paused)}
            disabled={busy || settings.paused === null || !settings.canAdmin}
          >
            {settings.paused ? (
              <PlayIcon size={14} aria-hidden="true" />
            ) : (
              <PauseIcon size={14} aria-hidden="true" />
            )}
            {settings.busy === "propose"
              ? copy.sending
              : settings.paused
                ? copy.resume
                : copy.pause}
          </button>
        )}
      </div>
    </section>
  );
}
