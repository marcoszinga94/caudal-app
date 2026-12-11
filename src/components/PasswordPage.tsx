import { EnvelopeSimpleIcon, LockKeyIcon } from "@phosphor-icons/react";
import { useEffect, useState, type ComponentProps } from "react";

import { localizePath, type Locale } from "../i18n";
import CaudalLogo from "./CaudalLogo";
import { MIN_ACCOUNT_PASSWORD, useCloudVault } from "../lib/app/cloud";

type Mode = "forgot" | "reset" | "change";

const COPY = {
  en: {
    forgotTitle: "Reset your password",
    forgotBody: "Enter the email of your Caudal account and we will send you a reset link.",
    resetTitle: "Choose a new password",
    resetBody: "Set a new password for your Caudal account.",
    changeTitle: "Change your password",
    changeBody: "Update the password of your Caudal account.",
    email: "Email",
    emailPlaceholder: "you@example.com",
    password: "New password",
    confirm: "Confirm new password",
    send: "Send reset link",
    retryIn: (seconds: number) => `Retry in ${seconds}s`,
    save: "Save password",
    saving: "Saving…",
    sent: "If that email has an account, we sent a reset link. Check your inbox.",
    updated: "Password updated. You can go back to the app.",
    invalidLink: "This reset link is invalid or has expired. Request a new one.",
    validating: "Validating the link…",
    signedOut: "Sign in to change your password.",
    notConfigured: "The cloud account is not configured. Ask the team for access.",
    passwordsDontMatch: "Passwords do not match.",
    minHint: (min: number) => `At least ${min} characters.`,
    back: "Back to the app",
    requestAnother: "Request another link",
    language: "ES",
    signIn: "Go to sign in",
  },
  es: {
    forgotTitle: "Recuperar contraseña",
    forgotBody: "Ingresá el email de tu cuenta de Caudal y te mandamos un link para restablecerla.",
    resetTitle: "Elegí una contraseña nueva",
    resetBody: "Definí una contraseña nueva para tu cuenta de Caudal.",
    changeTitle: "Cambiar contraseña",
    changeBody: "Actualizá la contraseña de tu cuenta de Caudal.",
    email: "Email",
    emailPlaceholder: "vos@ejemplo.com",
    password: "Contraseña nueva",
    confirm: "Confirmá la contraseña nueva",
    send: "Enviar link",
    retryIn: (seconds: number) => `Reintentar en ${seconds}s`,
    save: "Guardar contraseña",
    saving: "Guardando…",
    sent: "Si ese email tiene cuenta, te enviamos un link. Revisá tu casilla.",
    updated: "Contraseña actualizada. Podés volver a la app.",
    invalidLink: "Este link no es válido o venció. Pedí uno nuevo.",
    validating: "Validando el link…",
    signedOut: "Iniciá sesión para cambiar tu contraseña.",
    notConfigured: "La cuenta en la nube no está configurada. Pedile acceso al equipo.",
    passwordsDontMatch: "Las contraseñas no coinciden.",
    minHint: (min: number) => `Al menos ${min} caracteres.`,
    back: "Volver a la app",
    requestAnother: "Pedir otro link",
    language: "EN",
    signIn: "Ir a iniciar sesión",
  },
} as const;

const inputClass =
  "mt-1 w-full min-h-11 rounded-xl border border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

const primaryButton =
  "btn-neon inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-money px-3 py-2 text-sm font-semibold text-void transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40";

const linkClass = "text-xs text-faint underline underline-offset-4 hover:text-ink";

export default function PasswordPage(props: { mode: Mode; locale: Locale; alternateHref: string }) {
  const copy = COPY[props.locale];
  const cloud = useCloudVault(props.locale);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);
  const [checked, setChecked] = useState(props.mode !== "reset");

  useEffect(() => {
    if (props.mode !== "reset") return;
    const timer = window.setTimeout(() => setChecked(true), 1_200);
    return () => window.clearTimeout(timer);
  }, [props.mode]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1_000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const submitForgot: NonNullable<ComponentProps<"form">["onSubmit"]> = (event) => {
    event.preventDefault();
    setNotice(null);
    setLocalError(null);
    void cloud.resetPassword(email).then((ok) => {
      if (!ok) return;
      setNotice(copy.sent);
      setCooldown(60);
    });
  };

  const submitPassword: NonNullable<ComponentProps<"form">["onSubmit"]> = (event) => {
    event.preventDefault();
    setNotice(null);
    setLocalError(null);
    if (password.length < MIN_ACCOUNT_PASSWORD) {
      setLocalError(copy.minHint(MIN_ACCOUNT_PASSWORD));
      return;
    }
    if (password !== confirm) {
      setLocalError(copy.passwordsDontMatch);
      return;
    }
    void cloud.updatePassword(password).then((ok) => {
      if (!ok) return;
      setPassword("");
      setConfirm("");
      setNotice(copy.updated);
    });
  };

  const title =
    props.mode === "forgot"
      ? copy.forgotTitle
      : props.mode === "reset"
        ? copy.resetTitle
        : copy.changeTitle;
  const body =
    props.mode === "forgot"
      ? copy.forgotBody
      : props.mode === "reset"
        ? copy.resetBody
        : copy.changeBody;

  const disabled = cloud.status === "disabled";
  const resetUnavailable =
    props.mode === "reset" && checked && cloud.status === "signedOut" && !cloud.recovery;
  const changeSignedOut = props.mode === "change" && cloud.status === "signedOut";
  const showForm =
    !disabled &&
    !resetUnavailable &&
    !changeSignedOut &&
    (props.mode === "forgot" || props.mode === "change" || checked);

  const error = localError ?? cloud.error;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <a
          href={localizePath("/", props.locale)}
          className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <CaudalLogo markClassName="h-8 w-8" wordmarkClassName="text-base font-semibold" />
        </a>
        <a
          href={props.alternateHref}
          className={linkClass}
          hrefLang={props.locale === "es" ? "en" : "es"}
        >
          {copy.language}
        </a>
      </div>

      <section className="neon-frame mt-6 rounded-3xl p-6" aria-labelledby="password-title">
        <h1 id="password-title" className="text-2xl font-semibold tracking-tight text-ink">
          {title}
        </h1>
        <p className="mt-2 text-sm text-muted text-pretty">{body}</p>

        {disabled ? (
          <p className="mt-4 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
            {copy.notConfigured}
          </p>
        ) : null}

        {props.mode === "reset" && !checked ? (
          <p className="mt-4 text-sm text-muted" role="status">
            {copy.validating}
          </p>
        ) : null}

        {resetUnavailable ? (
          <p className="mt-4 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
            {copy.invalidLink}
          </p>
        ) : null}

        {changeSignedOut ? (
          <p className="mt-4 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
            {copy.signedOut}
          </p>
        ) : null}

        {notice ? (
          <p
            role="status"
            aria-live="polite"
            className="mt-4 rounded-xl border border-money/30 bg-money/10 px-3 py-2 text-sm text-money"
          >
            {notice}
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="mt-4 text-sm text-danger">
            {error}
          </p>
        ) : null}

        {showForm && props.mode === "forgot" ? (
          <form onSubmit={submitForgot} className="mt-5 space-y-3">
            <label className="block">
              <span className="text-xs text-faint">{copy.email}</span>
              <input
                type="email"
                required
                className={inputClass}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={copy.emailPlaceholder}
                autoComplete="email"
              />
            </label>
            <button type="submit" className={primaryButton} disabled={cloud.busy || cooldown > 0}>
              <EnvelopeSimpleIcon size={16} aria-hidden="true" />
              {cloud.busy ? copy.saving : cooldown > 0 ? copy.retryIn(cooldown) : copy.send}
            </button>
          </form>
        ) : null}

        {showForm && props.mode !== "forgot" ? (
          <form onSubmit={submitPassword} className="mt-5 space-y-3">
            {cloud.email ? (
              <p className="text-xs text-faint">
                {copy.email}: <span className="text-ink">{cloud.email}</span>
              </p>
            ) : null}
            <label className="block">
              <span className="text-xs text-faint">{copy.password}</span>
              <input
                type="password"
                required
                minLength={MIN_ACCOUNT_PASSWORD}
                className={inputClass}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
              />
            </label>
            <label className="block">
              <span className="text-xs text-faint">{copy.confirm}</span>
              <input
                type="password"
                required
                minLength={MIN_ACCOUNT_PASSWORD}
                className={inputClass}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
              />
            </label>
            <p className="text-xs text-faint">{copy.minHint(MIN_ACCOUNT_PASSWORD)}</p>
            <button type="submit" className={primaryButton} disabled={cloud.busy}>
              <LockKeyIcon size={16} aria-hidden="true" />
              {cloud.busy ? copy.saving : copy.save}
            </button>
          </form>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <a href={localizePath("/app", props.locale)} className={linkClass}>
            {copy.back}
          </a>
          {props.mode !== "forgot" ? (
            <a href={localizePath("/forgot-password", props.locale)} className={linkClass}>
              {copy.requestAnother}
            </a>
          ) : null}
          {changeSignedOut ? (
            <a href={localizePath("/app", props.locale)} className={linkClass}>
              {copy.signIn}
            </a>
          ) : null}
        </div>
      </section>
    </main>
  );
}
