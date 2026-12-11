// Debe ir primero: completa Buffer antes de que se evalúe @meshsdk/core.
import "../lib/polyfills";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { deserializeAddress } from "@meshsdk/core";
import {
  BuildingsIcon,
  CloudArrowUpIcon,
  CloudIcon,
  EnvelopeSimpleIcon,
  KeyIcon,
  LockKeyIcon,
  LockOpenIcon,
  PencilSimpleIcon,
  ShieldCheckIcon,
  SignInIcon,
  SignOutIcon,
  TrashIcon,
  UserIcon,
  UserPlusIcon,
  WalletIcon,
} from "@phosphor-icons/react";

import { config, isChainReady } from "../lib/cardano/config";
import {
  claimableLovelace,
  creationFeeLovelace,
  formatAda,
  formatDuration,
  MAX_STREAM_LOVELACE,
  MIN_PAYOUT_LOVELACE,
  MIN_STREAM_LOVELACE,
  progress,
  toAda,
  toLovelace,
  type ViewStream,
} from "../lib/app/model";
import {
  connectLocalAccount,
  connectWallet,
  listLocalAccounts,
  listWallets,
  removeLocalAccount,
  rolesFor,
  saveLocalAccount,
  shortAddress,
  updateLocalAccount,
  type LocalAccount,
  type Role,
  type Session,
  type WalletOption,
} from "../lib/app/session";
import { streamTotals, useStreams } from "../lib/app/useStreams";
import { friendlyError } from "../lib/app/errors";
import { MIN_ACCOUNT_PASSWORD, MIN_PASSPHRASE, useCloudVault, type CloudVault } from "../lib/app/cloud";
import AdminDashboard from "./AdminDashboard";

const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  empresa: "Empresa",
  trabajador: "Trabajador",
};

const inputClass =
  "field-neon w-full min-h-11 rounded-xl px-3 py-2 text-base text-ink placeholder:text-faint";

const primaryButton =
  "btn-neon inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-money px-3 py-2 text-sm font-semibold text-void transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40";

const ghostButton =
  "btn-ghost-neon inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-muted transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40";

export default function AppShell() {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [wallets, setWallets] = useState<WalletOption[]>([]);
  const [accounts, setAccounts] = useState<LocalAccount[]>([]);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());

  const store = useStreams(session);
  const cloud = useCloudVault();

  useEffect(() => {
    setWallets(listWallets());
    setAccounts(listLocalAccounts());
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const recipients = useMemo(
    () => store.streams.map((stream) => stream.recipient),
    [store.streams],
  );
  const roles = useMemo(
    () => (session ? rolesFor(session, recipients) : []),
    [session, recipients],
  );
  const roleKey = roles.join(",");

  // El rol no se adivina: hasta que la cadena responde no se sabe si la wallet
  // también es trabajadora, así que no se muestra ningún panel.
  useEffect(() => {
    if (!session) {
      setRole(null);
      return;
    }
    if (!store.loaded) return;
    const available = roleKey.split(",").filter(Boolean) as Role[];
    if (available.length > 0 && (!role || !available.includes(role))) setRole(available[0]);
  }, [session, store.loaded, roleKey, role]);

  const visible = useMemo(() => {
    if (!session || !role) return [];
    return store.streams.filter((stream) => {
      if (role === "admin") return true;
      if (role === "empresa") return stream.sender === session.pkh;
      return stream.recipient === session.pkh;
    });
  }, [store.streams, session, role]);

  const totals = useMemo(() => streamTotals(visible, now), [visible, now]);

  const signIn = async (name: string): Promise<void> => {
    setConnecting(name);
    setLoginError(null);
    try {
      const next = await connectWallet(name);
      setSession(next);
      setRole(null);
    } catch (error) {
      setLoginError(friendlyError(error));
    } finally {
      setConnecting(null);
    }
  };

  const signInLocal = async (account: LocalAccount): Promise<void> => {
    setConnecting(account.id);
    setLoginError(null);
    try {
      const next = await connectLocalAccount(account);
      setSession(next);
      setRole(null);
    } catch (error) {
      setLoginError(friendlyError(error));
    } finally {
      setConnecting(null);
    }
  };

  const addAccount = (label: string, words: string, remember: boolean): void => {
    setAccounts(saveLocalAccount(label, words, remember));
    setLoginError(null);
  };

  const editAccount = (id: string, label: string, words: string, remember: boolean): void => {
    setAccounts(updateLocalAccount(id, label, words, remember));
    setLoginError(null);
  };

  const dropAccount = (id: string): void => {
    setAccounts(removeLocalAccount(id));
  };

  const importLocalAccounts = async (): Promise<void> => {
    const local = listLocalAccounts();
    const imported = await cloud.importLocal(local);
    if (!imported) return;
    local.forEach((account) => removeLocalAccount(account.id));
    setAccounts(listLocalAccounts());
  };

  if (!session) {
    return (
      <Login
        wallets={wallets}
        accounts={accounts}
        cloud={cloud}
        connecting={connecting}
        error={loginError}
        onConnect={signIn}
        onConnectLocal={signInLocal}
        onSaveLocal={addAccount}
        onUpdateLocal={editAccount}
        onRemoveLocal={dropAccount}
        onImportLocal={importLocalAccounts}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-6 sm:py-8">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className="neon-dot h-2 w-2 shrink-0 rounded-full bg-money"
            aria-hidden="true"
          />
          <a href="/" className="text-sm font-semibold text-ink hover:underline">
            Caudal
          </a>
          <span className="hidden rounded-full border border-line bg-surface px-3 py-1 text-xs text-neon/80 sm:inline">
            preprod
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <div className="neon-frame flex min-w-0 items-center gap-2 rounded-xl px-3 py-2">
            <WalletIcon size={16} className="shrink-0 text-muted" aria-hidden="true" />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-xs text-faint">{shortAddress(session.address)}</p>
              <p className="hidden text-sm font-semibold text-ink sm:block">wallet conectada</p>
            </div>
          </div>
          <button
            type="button"
            className={ghostButton}
            onClick={() => setSession(null)}
            aria-label="Salir de la wallet"
          >
            <SignOutIcon size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      <nav
        className="-mx-6 mt-6 flex gap-2 overflow-x-auto px-6 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
        aria-label="Roles"
      >
        {!store.loaded ? (
          <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-sm text-faint">
            Detectando permisos…
          </span>
        ) : (
          roles.map((item) => {
            const Icon =
              item === "admin" ? ShieldCheckIcon : item === "empresa" ? BuildingsIcon : UserIcon;
            const active = role === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => setRole(item)}
                aria-current={active ? "page" : undefined}
                className={
                  "inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent " +
                  (active
                    ? "neon-chip-active border-money/40 bg-money/10 text-money"
                    : "border-line bg-surface text-muted hover:bg-surface-2")
                }
              >
                <Icon size={16} aria-hidden="true" />
                {ROLE_LABEL[item]}
              </button>
            );
          })
        )}
        <span className="ml-auto hidden self-center text-xs text-faint sm:inline">
          Permisos derivados de la wallet y de la cadena
        </span>
      </nav>

      {store.missing.length > 0 ? (
        <p className="mt-6 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
          Falta configuración para operar en preprod: {store.missing.join(", ")}. Completala en{" "}
          <code className="text-warn">.env</code>.
        </p>
      ) : null}

      {store.error ? (
        <div
          className="mt-6 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
          role="alert"
        >
          <p>{store.error}</p>
          {store.errorDetail ? (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs opacity-80">Detalle técnico</summary>
              <pre className="mt-2 whitespace-pre-wrap break-words text-xs opacity-80">
                {store.errorDetail}
              </pre>
            </details>
          ) : null}
        </div>
      ) : null}

      {store.progress ? (
        <p
          className="mt-6 flex items-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-accent"
          role="status"
        >
          <span
            className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent"
            aria-hidden="true"
          ></span>
          {store.progress}
        </p>
      ) : null}

      {role === "admin" ? (
        <AdminDashboard
          streams={store.streams}
          now={now}
          scriptAddress={store.scriptAddress}
          nftPolicyId={store.nftPolicyId}
          paused={store.paused}
          onRefresh={store.refresh}
        />
      ) : (
        <>
          <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="neon-frame col-span-2 rounded-2xl p-4 sm:col-span-1">
              <p className="text-xs text-faint">Disponible ahora</p>
              <p className="glow-money mt-1 text-3xl font-semibold text-money sm:text-2xl">
                {formatAda(totals.available)} ADA
              </p>
            </div>
            <div className="neon-frame rounded-2xl p-4">
              <p className="text-xs text-faint">Streams activos</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{totals.active}</p>
              <p className="text-xs text-faint">
                comisión {(config.createFeeBps / 100).toFixed(2).replace(".", ",")} % al abrir
              </p>
            </div>
            <div className="neon-frame rounded-2xl p-4">
              <p className="text-xs text-faint">Comisión de creación</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
                {formatAda(totals.fee)} ADA
              </p>
              <p className="text-xs text-faint">
                {store.paused === null
                  ? "pausa desconocida"
                  : store.paused
                    ? "protocolo pausado"
                    : "protocolo activo"}
              </p>
            </div>
          </section>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <div className="min-w-0 space-y-6">
              {role === null ? (
                <div className="neon-frame rounded-2xl p-6" aria-busy="true">
                  <div className="h-5 w-40 rounded bg-surface-3 motion-safe:animate-pulse" />
                  <div className="mt-4 h-3 w-full rounded bg-surface-3 motion-safe:animate-pulse" />
                  <div className="mt-2 h-3 w-2/3 rounded bg-surface-3 motion-safe:animate-pulse" />
                </div>
              ) : null}
              {role === "empresa" ? (
                <CreateForm
                  onCreate={store.create}
                  pending={store.pending === "create"}
                  disabled={store.missing.length > 0}
                />
              ) : null}
              {role === "trabajador" ? (
                <div className="neon-frame rounded-2xl p-6">
                  <h2 className="text-lg font-semibold text-ink">Tu cobro</h2>
                  <p className="mt-2 text-sm text-muted text-pretty">
                    Entrás, ves cuánto tenés disponible y cobrás cuando querés. Cada cobro deja el
                    resto corriendo.
                  </p>
                  <p className="mt-4 text-xs text-faint">
                    {store.streams.length === 0
                      ? "Todavía no hay streams para esta wallet."
                      : `${visible.length} stream${visible.length === 1 ? "" : "s"} a tu nombre.`}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="min-w-0 space-y-3">
              {store.loading || role === null ? (
                <div className="space-y-3" aria-busy="true">
                  <div className="neon-frame h-40 rounded-2xl motion-safe:animate-pulse" />
                  <div className="neon-frame h-40 rounded-2xl motion-safe:animate-pulse" />
                </div>
              ) : visible.length === 0 ? (
                <EmptyState role={role} />
              ) : (
                visible.map((stream) => (
                  <StreamCard
                    key={stream.id}
                    stream={stream}
                    now={now}
                    role={role}
                    paused={store.paused === true}
                    pending={store.pending === stream.id}
                    onClaim={() => void store.claim(stream)}
                    onCancel={() => void store.cancel(stream)}
                  />
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ------------------------------- LOGIN ----------------------------------------

function Login(props: {
  wallets: WalletOption[];
  accounts: LocalAccount[];
  cloud: CloudVault;
  connecting: string | null;
  error: string | null;
  onConnect: (name: string) => Promise<void>;
  onConnectLocal: (account: LocalAccount) => Promise<void>;
  onSaveLocal: (label: string, words: string, remember: boolean) => void;
  onUpdateLocal: (id: string, label: string, words: string, remember: boolean) => void;
  onRemoveLocal: (id: string) => void;
  onImportLocal: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<{ scope: "local" | "cloud"; id: string | null } | null>(
    null,
  );
  const [label, setLabel] = useState("");
  const [words, setWords] = useState("");
  const [accountError, setAccountError] = useState<string | null>(null);
  const [testOnly, setTestOnly] = useState(false);
  const [remember, setRemember] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authMode, setAuthMode] = useState<"signIn" | "signUp" | "link" | "reset">("signIn");
  const [notice, setNotice] = useState<string | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [linkSent, setLinkSent] = useState(false);

  const resetForm = (): void => {
    setEditing(null);
    setLabel("");
    setWords("");
    setAccountError(null);
    setTestOnly(false);
    setRemember(false);
  };

  const startAdd = (scope: "local" | "cloud"): void => {
    setEditing({ scope, id: null });
    setLabel("");
    setWords("");
    setAccountError(null);
    setTestOnly(false);
    setRemember(false);
  };

  const startEdit = (scope: "local" | "cloud", account: LocalAccount): void => {
    setEditing({ scope, id: account.id });
    setLabel(account.label);
    setWords(account.words);
    setAccountError(null);
    setTestOnly(false);
    setRemember(false);
  };

  const saveAccount = async (): Promise<void> => {
    if (!editing) return;
    if (!testOnly) {
      setAccountError("Confirmá que es una cuenta de prueba de Preprod y no una wallet real.");
      return;
    }
    setAccountError(null);
    try {
      if (editing.scope === "local") {
        if (editing.id) props.onUpdateLocal(editing.id, label, words, remember);
        else props.onSaveLocal(label, words, remember);
        resetForm();
        return;
      }
      const ok = editing.id
        ? await props.cloud.edit(editing.id, label, words)
        : await props.cloud.add(label, words);
      if (ok) resetForm();
    } catch (error) {
      setAccountError(friendlyError(error));
    }
  };

  const submitAccount: NonNullable<ComponentProps<"form">["onSubmit"]> = (event) => {
    event.preventDefault();
    void saveAccount();
  };

  const submitLink: NonNullable<ComponentProps<"form">["onSubmit"]> = (event) => {
    event.preventDefault();
    setNotice(null);
    void props.cloud.sendLink(email).then((ok) => {
      if (ok) setLinkSent(true);
    });
  };

  const submitSignIn: NonNullable<ComponentProps<"form">["onSubmit"]> = (event) => {
    event.preventDefault();
    setNotice(null);
    void props.cloud.signIn(email, password).then((ok) => {
      if (ok) setPassword("");
    });
  };

  const submitSignUp: NonNullable<ComponentProps<"form">["onSubmit"]> = (event) => {
    event.preventDefault();
    setNotice(null);
    void props.cloud.signUp(email, password).then((outcome) => {
      setPassword("");
      if (outcome === "confirmEmail") {
        setNotice(
          `Te mandamos un mail a ${email} para confirmar la cuenta. Abrilo y después iniciá sesión.`,
        );
      }
    });
  };

  const switchAuth = (mode: "signIn" | "signUp" | "link" | "reset"): void => {
    setAuthMode(mode);
    setPassword("");
    setConfirmPassword("");
    setRecoveryError(null);
    setNotice(null);
    setLinkSent(false);
  };

  const submitReset: NonNullable<ComponentProps<"form">["onSubmit"]> = (event) => {
    event.preventDefault();
    setNotice(null);
    void props.cloud.resetPassword(email).then((ok) => {
      if (ok) {
        setNotice(
          `Te mandamos un mail a ${email} con un link para definir tu contraseña. Abrilo en este dispositivo.`,
        );
      }
    });
  };

  const submitNewPassword: NonNullable<ComponentProps<"form">["onSubmit"]> = (event) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      setRecoveryError("Las contraseñas no coinciden.");
      return;
    }
    setRecoveryError(null);
    void props.cloud.updatePassword(password).then((ok) => {
      if (!ok) return;
      setPassword("");
      setConfirmPassword("");
      setNotice("Contraseña actualizada. Ya podés entrar con ella.");
    });
  };

  const submitUnlock: NonNullable<ComponentProps<"form">["onSubmit"]> = (event) => {
    event.preventDefault();
    setNotice(null);
    void props.cloud.unlock(passphrase).then(() => setPassphrase(""));
  };

  const signOut = (): void => {
    setNotice(null);
    void props.cloud.signOut();
  };

  const accountForm = () => (
    <form
      onSubmit={submitAccount}
      className="neon-frame neon-frame-2 mt-4 space-y-3 rounded-2xl p-4"
    >
      <p className="text-sm font-semibold text-ink">
        {editing?.id ? "Editar cuenta" : "Nueva cuenta"}
      </p>
      <label className="block">
        <span className="text-xs text-faint">Nombre</span>
        <input
          className={inputClass + " mt-1"}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="Admin, Empresa, Trabajador"
          autoComplete="off"
        />
      </label>
      <label className="block">
        <span className="text-xs text-faint">Frase semilla</span>
        <textarea
          className={inputClass + " mt-1 resize-none"}
          value={words}
          onChange={(event) => setWords(event.target.value)}
          placeholder="doce o veinticuatro palabras separadas por espacios"
          rows={3}
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <label className="flex items-start gap-2 text-xs text-warn">
        <input
          type="checkbox"
          checked={testOnly}
          onChange={(event) => setTestOnly(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-money"
        />
        <span>Confirmo que es una cuenta de prueba de Preprod y no una wallet real.</span>
      </label>
      <label className="flex items-start gap-2 text-xs text-faint">
        <input
          type="checkbox"
          checked={remember}
          onChange={(event) => setRemember(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-accent"
        />
        <span>Recordar en este navegador (queda en localStorage, sin cifrar).</span>
      </label>
      {accountError ? (
        <p className="text-sm text-danger" role="alert">
          {accountError}
        </p>
      ) : null}
      <p className="text-xs text-warn text-pretty">
        Solo para pruebas en Preprod. No uses una frase de mainnet NI una wallet con fondos reales.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" className={primaryButton} disabled={props.connecting !== null || !testOnly}>
          {editing?.id ? "Guardar cambios" : "Agregar cuenta"}
        </button>
        <button type="button" className={ghostButton} onClick={resetForm}>
          Cancelar
        </button>
      </div>
    </form>
  );

  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-12 sm:py-16">
      <div className="flex items-center justify-between gap-3">
        <a
          href="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          ← Caudal
        </a>
        <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-neon/80">
          preprod
        </span>
      </div>

      <h1 className="mt-8 text-4xl font-semibold tracking-tight text-balance">
        Entrá con tu wallet
      </h1>
      <p className="mt-4 text-base text-muted text-pretty">
        La identidad es la wallet y los permisos salen de la cadena. Admin ve el protocolo,
        empresa abre streams, trabajador cobra. Las cuentas en la nube son opcionales: suman
        un login con email.
      </p>

      <div className="neon-frame mt-8 rounded-3xl p-6">
        <div className="flex items-center gap-2">
          <WalletIcon size={18} className="text-money" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-ink">Wallet CIP-30 en preprod</h2>
        </div>

        {props.wallets.length === 0 ? (
          <div className="neon-frame neon-frame-2 mt-4 rounded-2xl p-4">
            <p className="text-sm text-muted text-pretty">
              No detecté wallets instaladas. Instalá Lace o Eternl y recargá la página.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <a href="https://www.lace.io" target="_blank" rel="noreferrer" className={ghostButton}>
                Descargar Lace
              </a>
              <a href="https://eternl.io" target="_blank" rel="noreferrer" className={ghostButton}>
                Descargar Eternl
              </a>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {props.wallets.map((wallet) => (
                <button
                  key={wallet.name}
                  type="button"
                  className={primaryButton + " w-full capitalize"}
                  disabled={props.connecting !== null}
                  onClick={() => void props.onConnect(wallet.name)}
                >
                  {wallet.icon ? (
                    <img src={wallet.icon} alt="" className="h-5 w-5 rounded" />
                  ) : (
                    <WalletIcon size={16} aria-hidden="true" />
                  )}
                  {props.connecting === wallet.name ? "Conectando…" : wallet.name}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-faint text-pretty">
              La cuenta la elegís en el popup de la wallet. Para cambiar de cuenta, salí y volvé a
              conectar.
            </p>
          </>
        )}

        {props.error ? (
          <p className="mt-4 text-sm text-danger" role="alert">
            {props.error}
          </p>
        ) : null}
      </div>

      {props.cloud.configured ? (
        <div className="neon-frame mt-6 rounded-3xl p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CloudIcon size={18} className="text-money" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-ink">Cuentas en la nube</h2>
            </div>
            {props.cloud.status === "unlocked" ? (
              <button type="button" className={ghostButton} onClick={() => props.cloud.lock()}>
                <LockKeyIcon size={16} aria-hidden="true" />
                Bloquear
              </button>
            ) : null}
          </div>
          <p className="mt-2 text-sm text-muted text-pretty">
            Cifradas en Supabase. La contraseña de la cuenta y la passphrase del vault son
            distintas: esta última nunca sale de este navegador.
          </p>

          {notice ? (
            <p
              className="mt-4 rounded-xl border border-line bg-surface-3 px-3 py-2 text-sm text-money text-pretty"
              role="status"
            >
              {notice}
            </p>
          ) : null}

          {props.cloud.recovery ? (
            <form
              onSubmit={submitNewPassword}
              className="neon-frame neon-frame-2 mt-4 space-y-3 rounded-2xl p-4"
            >
              <p className="text-sm font-semibold text-ink">Definí tu nueva contraseña</p>
              <label className="block">
                <span className="text-xs text-faint">Nueva contraseña</span>
                <input
                  type="password"
                  required
                  minLength={MIN_ACCOUNT_PASSWORD}
                  className={inputClass + " mt-1"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                />
              </label>
              <label className="block">
                <span className="text-xs text-faint">Repetí la contraseña</span>
                <input
                  type="password"
                  required
                  minLength={MIN_ACCOUNT_PASSWORD}
                  className={inputClass + " mt-1"}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                />
              </label>
              {recoveryError ? (
                <p className="text-sm text-danger" role="alert">
                  {recoveryError}
                </p>
              ) : null}
              <button type="submit" className={primaryButton} disabled={props.cloud.busy}>
                <LockOpenIcon size={16} aria-hidden="true" />
                {props.cloud.busy ? "Guardando…" : "Guardar contraseña"}
              </button>
              <p className="text-xs text-faint text-pretty">
                Mínimo {MIN_ACCOUNT_PASSWORD} caracteres. Es la contraseña de la cuenta, distinta de
                la passphrase del vault.
              </p>
            </form>
          ) : props.cloud.status === "signedOut" ? (
            <div className="mt-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={authMode === "signIn" ? primaryButton : ghostButton}
                  aria-pressed={authMode === "signIn"}
                  onClick={() => switchAuth("signIn")}
                >
                  <SignInIcon size={16} aria-hidden="true" />
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  className={authMode === "signUp" ? primaryButton : ghostButton}
                  aria-pressed={authMode === "signUp"}
                  onClick={() => switchAuth("signUp")}
                >
                  <UserPlusIcon size={16} aria-hidden="true" />
                  Crear cuenta
                </button>
                <button
                  type="button"
                  className={authMode === "link" ? primaryButton : ghostButton}
                  aria-pressed={authMode === "link"}
                  onClick={() => switchAuth("link")}
                >
                  <EnvelopeSimpleIcon size={16} aria-hidden="true" />
                  Link de email
                </button>
              </div>

              {authMode === "link" ? (
                linkSent ? (
                  <div className="neon-frame neon-frame-2 mt-4 rounded-2xl p-4">
                    <p className="text-sm text-muted text-pretty">
                      Te mandamos un link a <span className="text-ink">{email}</span>. Abrilo en este
                      dispositivo para entrar.
                    </p>
                    <button
                      type="button"
                      className={ghostButton + " mt-3"}
                      onClick={() => setLinkSent(false)}
                    >
                      Usar otro email
                    </button>
                  </div>
                ) : (
                  <form onSubmit={submitLink} className="mt-4 space-y-3">
                    <label className="block">
                      <span className="text-xs text-faint">Email</span>
                      <input
                        type="email"
                        required
                        className={inputClass + " mt-1"}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="vos@ejemplo.com"
                        autoComplete="email"
                      />
                    </label>
                    <button type="submit" className={primaryButton} disabled={props.cloud.busy}>
                      <EnvelopeSimpleIcon size={16} aria-hidden="true" />
                      {props.cloud.busy ? "Enviando…" : "Enviar link de acceso"}
                    </button>
                    <p className="text-xs text-faint text-pretty">
                      Te llega un mail de Supabase con un link. La passphrase del vault se pide
                      después.
                    </p>
                  </form>
                )
              ) : authMode === "reset" ? (
                <form onSubmit={submitReset} className="mt-4 space-y-3">
                  <label className="block">
                    <span className="text-xs text-faint">Email</span>
                    <input
                      type="email"
                      required
                      className={inputClass + " mt-1"}
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="vos@ejemplo.com"
                      autoComplete="email"
                    />
                  </label>
                  <button type="submit" className={primaryButton} disabled={props.cloud.busy}>
                    <EnvelopeSimpleIcon size={16} aria-hidden="true" />
                    {props.cloud.busy ? "Enviando…" : "Enviar link para cambiar contraseña"}
                  </button>
                  <button
                    type="button"
                    className={ghostButton}
                    onClick={() => switchAuth("signIn")}
                  >
                    Volver a iniciar sesión
                  </button>
                  <p className="text-xs text-faint text-pretty">
                    Te llega un mail de Supabase. Abrilo para definir una contraseña nueva.
                  </p>
                </form>
              ) : (
                <form
                  onSubmit={authMode === "signIn" ? submitSignIn : submitSignUp}
                  className="mt-4 space-y-3"
                >
                  <label className="block">
                    <span className="text-xs text-faint">Email</span>
                    <input
                      type="email"
                      required
                      className={inputClass + " mt-1"}
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="vos@ejemplo.com"
                      autoComplete="email"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-faint">Contraseña de la cuenta</span>
                    <input
                      type="password"
                      required
                      minLength={authMode === "signUp" ? MIN_ACCOUNT_PASSWORD : undefined}
                      className={inputClass + " mt-1"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete={authMode === "signIn" ? "current-password" : "new-password"}
                    />
                  </label>
                  <button type="submit" className={primaryButton} disabled={props.cloud.busy}>
                    {authMode === "signIn" ? (
                      <SignInIcon size={16} aria-hidden="true" />
                    ) : (
                      <UserPlusIcon size={16} aria-hidden="true" />
                    )}
                    {props.cloud.busy
                      ? authMode === "signIn"
                        ? "Entrando…"
                        : "Creando…"
                      : authMode === "signIn"
                        ? "Iniciar sesión"
                        : "Crear cuenta"}
                  </button>
                  <p className="text-xs text-faint text-pretty">
                    {authMode === "signIn"
                      ? "Usá la contraseña de tu cuenta en la nube, no la del vault. Si no tenés cuenta, creá una."
                      : `La contraseña debe tener al menos ${MIN_ACCOUNT_PASSWORD} caracteres. Supabase puede pedirte confirmar el mail antes de entrar.`}
                  </p>
                  {authMode === "signIn" ? (
                    <button
                      type="button"
                      className="text-xs text-faint underline underline-offset-4 hover:text-ink"
                      onClick={() => switchAuth("reset")}
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  ) : null}
                </form>
              )}
            </div>
          ) : props.cloud.status === "locked" ? (
            <form onSubmit={submitUnlock} className="mt-4 space-y-3">
              <p className="text-sm text-muted">
                Sesión: <span className="text-ink">{props.cloud.email}</span>
              </p>
              <label className="block">
                <span className="text-xs text-faint">Contraseña del vault</span>
                <input
                  type="password"
                  required
                  className={inputClass + " mt-1"}
                  value={passphrase}
                  onChange={(event) => setPassphrase(event.target.value)}
                  autoComplete="current-password"
                />
              </label>
              <p className="text-xs text-faint text-pretty">
                Mínimo {MIN_PASSPHRASE} caracteres si es la primera vez. Las bóvedas existentes
                conservan su contraseña.
              </p>
              {passphrase.length > 0 ? (
                <p
                  className={
                    passphrase.length >= MIN_PASSPHRASE ? "text-xs text-money" : "text-xs text-warn"
                  }
                >
                  {passphrase.length >= MIN_PASSPHRASE
                    ? "Largo aceptable"
                    : `Faltan ${MIN_PASSPHRASE - passphrase.length} caracteres`}
                </p>
              ) : null}
              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="submit" className={primaryButton} disabled={props.cloud.busy}>
                  <LockOpenIcon size={16} aria-hidden="true" />
                  {props.cloud.busy ? "Abriendo…" : "Desbloquear"}
                </button>
                <button
                  type="button"
                  className={ghostButton}
                  onClick={signOut}
                >
                  Salir
                </button>
              </div>
              <p className="text-xs text-faint text-pretty">
                La primera vez, esta contraseña crea el vault. Si la olvidás, las cuentas no se
                pueden recuperar.
              </p>
            </form>
          ) : (
            <div className="mt-4">
              <p className="text-sm text-muted">
                Sesión: <span className="text-ink">{props.cloud.email}</span>
              </p>

              {props.cloud.accounts.length > 0 ? (
                <div className="mt-4 space-y-2">
                  {props.cloud.accounts.map((account) => (
                    <div key={account.id} className="flex items-center gap-2">
                      <button
                        type="button"
                        className={ghostButton + " min-w-0 flex-1 justify-start"}
                        disabled={props.connecting !== null}
                        onClick={() => void props.onConnectLocal(account)}
                      >
                        <UserIcon size={16} aria-hidden="true" />
                        <span className="truncate">
                          {props.connecting === account.id ? "Conectando…" : account.label}
                        </span>
                      </button>
                      <button
                        type="button"
                        className={ghostButton + " px-3"}
                        aria-label={`Editar ${account.label}`}
                        onClick={() => startEdit("cloud", account)}
                      >
                        <PencilSimpleIcon size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={ghostButton + " px-3"}
                        aria-label={`Borrar ${account.label}`}
                        onClick={() => void props.cloud.remove(account.id)}
                      >
                        <TrashIcon size={16} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-faint">Todavía no hay cuentas en la nube.</p>
              )}

              {editing?.scope === "cloud" ? accountForm() : null}

              <div className="mt-4 flex flex-wrap gap-2">
                {editing?.scope !== "cloud" ? (
                  <button
                    type="button"
                    className={ghostButton}
                    onClick={() => startAdd("cloud")}
                    disabled={props.cloud.busy}
                  >
                    Agregar cuenta
                  </button>
                ) : null}
                {props.accounts.length > 0 ? (
                  <button
                    type="button"
                    className={ghostButton}
                    onClick={() => void props.onImportLocal()}
                    disabled={props.cloud.busy}
                  >
                    <CloudArrowUpIcon size={16} aria-hidden="true" />
                    Importar locales ({props.accounts.length})
                  </button>
                ) : null}
                <button
                  type="button"
                  className={ghostButton}
                  onClick={signOut}
                >
                  Salir
                </button>
              </div>
            </div>
          )}

          {props.cloud.error ? (
            <p className="mt-4 text-sm text-danger" role="alert">
              {props.cloud.error}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="neon-frame mt-6 rounded-3xl p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyIcon size={18} className="text-money" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-ink">Cuentas en este navegador</h2>
          </div>
          {editing?.scope !== "local" ? (
            <button
              type="button"
              className={ghostButton}
              onClick={() => startAdd("local")}
              disabled={props.connecting !== null}
            >
              Agregar
            </button>
          ) : null}
        </div>

        <p className="mt-2 text-sm text-muted text-pretty">
          Para alternar entre admin, empresa y trabajador sin pasar por el popup. Viven
          en la pestaña actual; si marcás “Recordar”, quedan en localStorage sin
          cifrar. Usalas solo en Preprod.
        </p>

        {props.accounts.length > 0 ? (
          <div className="mt-4 space-y-2">
            {props.accounts.map((account) => (
              <div key={account.id} className="flex items-center gap-2">
                <button
                  type="button"
                  className={ghostButton + " min-w-0 flex-1 justify-start"}
                  disabled={props.connecting !== null}
                  onClick={() => void props.onConnectLocal(account)}
                >
                  <UserIcon size={16} aria-hidden="true" />
                  <span className="truncate">
                    {props.connecting === account.id ? "Conectando…" : account.label}
                  </span>
                </button>
                <button
                  type="button"
                  className={ghostButton + " px-3"}
                  aria-label={`Editar ${account.label}`}
                  onClick={() => startEdit("local", account)}
                >
                  <PencilSimpleIcon size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={ghostButton + " px-3"}
                  aria-label={`Borrar ${account.label}`}
                  onClick={() => props.onRemoveLocal(account.id)}
                >
                  <TrashIcon size={16} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-faint">Todavía no agregaste ninguna.</p>
        )}

        {editing?.scope === "local" ? accountForm() : null}
      </div>

      <p className="mt-6 text-xs text-faint text-pretty">
        {isChainReady()
          ? "Preprod configurado: las acciones firman transacciones reales."
          : "Falta la configuración de preprod (Settings y tesorería). Las acciones quedan deshabilitadas hasta completarla."}
      </p>
    </div>
  );
}

// ------------------------------ COMPONENTS ------------------------------------

function CreateForm(props: {
  onCreate: (input: { recipientAddress: string; totalLovelace: number; days: number }) => Promise<void>;
  pending: boolean;
  disabled: boolean;
}) {
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("600");
  const [days, setDays] = useState("30");
  const [error, setError] = useState<string | null>(null);

  const parsedAmount = Number(amount.replace(",", "."));
  const maxAda = toAda(MAX_STREAM_LOVELACE);
  const totalLovelace =
    Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= maxAda
      ? toLovelace(parsedAmount)
      : 0;
  const createFee = creationFeeLovelace(totalLovelace, config.createFeeBps);

  const submit: NonNullable<ComponentProps<"form">["onSubmit"]> = async (event) => {
    event.preventDefault();
    const address = recipient.trim();
    const ada = Number(amount.replace(",", "."));
    const duration = Number(days);

    if (address.length < 10) {
      setError("Pegá la dirección de la wallet del trabajador.");
      return;
    }
    try {
      deserializeAddress(address);
    } catch {
      setError("Esa dirección no es válida. Copiala de la wallet del trabajador y que empiece con addr_test1.");
      return;
    }
    if (!Number.isFinite(ada) || ada < toAda(MIN_STREAM_LOVELACE)) {
      setError("El monto mínimo es 10 ADA.");
      return;
    }
    const totalLovelace = toLovelace(ada);
    if (!Number.isSafeInteger(totalLovelace) || totalLovelace > MAX_STREAM_LOVELACE) {
      setError(`El monto máximo es ${formatAda(MAX_STREAM_LOVELACE)} ADA.`);
      return;
    }
    if (!Number.isFinite(duration) || duration < 1 || duration > 365) {
      setError("La duración va de 1 a 365 días.");
      return;
    }
    setError(null);
    await props.onCreate({
      recipientAddress: address,
      totalLovelace,
      days: duration,
    });
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="neon-frame rounded-2xl p-6">
      <h2 className="text-lg font-semibold text-ink">Abrir un stream</h2>
      <p className="mt-1 text-sm text-muted text-pretty">
        Bloquea el monto en el script y empieza a devengarse ahora.
      </p>

      <div className="mt-6 space-y-4">
        <label className="block">
          <span className="text-xs text-faint">Dirección del trabajador</span>
          <input
            className={inputClass + " mt-1"}
            value={recipient}
            onChange={(event) => setRecipient(event.target.value)}
            placeholder="addr_test1…"
            autoComplete="off"
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs text-faint">Monto total (ADA)</span>
            <input className={inputClass + " mt-1"} value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
          </label>
          <label className="block">
            <span className="text-xs text-faint">Duración (días)</span>
            <input className={inputClass + " mt-1"} value={days} onChange={(event) => setDays(event.target.value)} inputMode="numeric" />
          </label>
        </div>
        <p className="text-xs text-faint">
          {totalLovelace > 0 && createFee > 0
            ? `Comisión de apertura: ${formatAda(createFee)} ADA (${(config.createFeeBps / 100).toFixed(2).replace(".", ",")} %). Se paga además del monto.`
            : "Comisión de apertura: sin cargo para este monto."}
        </p>
        <p className="text-xs text-faint">Máximo: {formatAda(MAX_STREAM_LOVELACE)} ADA.</p>
      </div>
      {error ? (
        <p className="mt-4 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        className={primaryButton + " mt-6 w-full"}
        disabled={props.pending || props.disabled}
      >
        {props.pending ? "Firmando…" : "Abrir stream"}
      </button>

      {props.disabled ? (
        <p className="mt-3 text-xs text-warn text-pretty">
          Falta configurar Settings y la tesorería en <code>.env</code>. Sin eso el
          contrato no tiene parámetros y la transacción no se puede construir.
        </p>
      ) : null}
    </form>
  );
}

function StreamCard(props: {
  stream: ViewStream;
  now: number;
  role: Role;
  paused: boolean;
  pending: boolean;
  onClaim: () => void;
  onCancel: () => void;
}) {
  const { stream, now } = props;
  const available = claimableLovelace(stream, now);
  const done = progress(stream, now);
  const barRef = useRef<HTMLDivElement>(null);

  // El ancho se aplica por CSSOM: no genera un atributo `style` y el CSP puede
  // bloquear los estilos inline.
  useLayoutEffect(() => {
    if (barRef.current) {
      barRef.current.style.width = `${Math.round(done * 100)}%`;
    }
  }, [done]);
  const canClaim =
    props.role === "trabajador" &&
    stream.status === "active" &&
    available > 0 &&
    available >= MIN_PAYOUT_LOVELACE &&
    !props.paused &&
    isChainReady();
  const canCancel = props.role === "empresa" && stream.status === "active" && isChainReady();

  const counterpartyLabel = props.role === "empresa" ? "Para" : "De";
  const counterparty = props.role === "empresa" ? stream.recipient : stream.sender;

  return (
    <article
      className={
        "neon-frame rounded-2xl p-4 " + (stream.status === "active" ? "" : "neon-frame-2")
      }
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-faint">
            {props.role === "admin" ? "Stream" : counterpartyLabel}
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-ink">
            {props.role === "admin"
              ? `${stream.recipient.slice(0, 10)}… · ${stream.sender.slice(0, 8)}…`
              : counterparty}
          </p>
          <p className="mt-0.5 truncate text-xs text-faint">
            UTxO {stream.id.slice(0, 16)}…
          </p>
        </div>
        <span
          className={
            "shrink-0 rounded-full border px-3 py-1 text-xs " +
            (stream.status === "active" ? "border-money/30 bg-money/10 text-money" : "border-line bg-surface-2 text-muted")
          }
        >
          {stream.status === "active" ? "activo" : "cancelado"}
        </span>
      </header>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs text-faint">Disponible</p>
          <p className="text-3xl font-semibold tabular-nums text-ink">
            {formatAda(available)} <span className="text-base font-normal text-muted">ADA</span>
          </p>
        </div>
        <p className="text-xs text-muted">
          {formatAda(stream.withdrawn)} cobrado de {formatAda(stream.total)} ADA
        </p>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-3">
        <div
          ref={barRef}
          className="neon-bar h-full rounded-full transition-all duration-700 ease-[cubic-bezier(0.32,0.72,0,1)]"
        />
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-faint">
          {stream.status === "active" ? `termina en ${formatDuration(stream.end - now)}` : "cancelado"}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {props.role === "empresa" ? (
            <button
              type="button"
              className={ghostButton + " w-full sm:w-auto"}
              disabled={!canCancel || props.pending}
              onClick={props.onCancel}
            >
              {props.pending ? "Firmando…" : "Cancelar"}
            </button>
          ) : null}
          {props.role === "trabajador" ? (
            <button
              type="button"
              className={primaryButton + " w-full sm:w-auto"}
              disabled={!canClaim || props.pending}
              onClick={props.onClaim}
            >
              {props.pending ? "Firmando…" : `Cobrar ${formatAda(available)} ADA`}
            </button>
          ) : null}
        </div>
      </div>

      {props.role === "empresa" && stream.status === "active" ? (
        <p className="mt-2 text-xs text-faint">
          Al cancelar, el trabajador recibe lo devengado hasta ese momento.
        </p>
      ) : null}

      {props.role === "trabajador" && available > 0 && available < MIN_PAYOUT_LOVELACE ? (
        <p className="mt-2 text-xs text-faint">
          Mínimo para cobrar: {formatAda(MIN_PAYOUT_LOVELACE)} ADA. Faltan{" "}
          {formatAda(MIN_PAYOUT_LOVELACE - available)} ADA.
        </p>
      ) : null}

      {props.role === "trabajador" && props.paused ? (
        <p className="mt-2 text-xs text-warn">Protocolo pausado: los cobros están bloqueados.</p>
      ) : null}
    </article>
  );
}

function EmptyState(props: { role: Role }) {
  const copy =
    props.role === "empresa"
      ? "Todavía no abriste ningún stream. Usá el formulario para crear el primero."
      : props.role === "trabajador"
        ? "Esta wallet no es destinataria de ningún stream."
        : "No hay streams en el script.";
  return (
    <div className="neon-frame rounded-2xl p-6">
      <p className="text-base font-semibold text-ink">Nada por acá</p>
      <p className="mt-1 text-sm text-muted text-pretty">{copy}</p>
    </div>
  );
}
