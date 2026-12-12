// Debe ir primero: completa Buffer antes de que se evalúe @meshsdk/core.
import "../lib/polyfills";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { deserializeAddress } from "@meshsdk/core";
import {
  BuildingsIcon,
  CircleNotchIcon,
  CloudArrowUpIcon,
  CloudIcon,
  EnvelopeSimpleIcon,
  EyeIcon,
  EyeSlashIcon,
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

import CaudalLogo from "./CaudalLogo";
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
  preferredRole,
  rememberRole,
  removeLocalAccount,
  saveLocalAccount,
  shortAddress,
  updateLocalAccount,
  type LocalAccount,
  type Role,
  type Session,
  type WalletOption,
} from "../lib/app/session";
import { streamTotals, useStreams, type PendingCreate } from "../lib/app/useStreams";
import PayrollPassport from "./PayrollPassport";
import PayrollRoster from "./PayrollRoster";
import { listEmployees, saveEmployees, type Employee } from "../lib/app/roster";
import { explorerTxUrl } from "../lib/cardano/explorer";
import { cancelPayoutLovelace, CANCEL_VALIDITY_WINDOW_MS } from "../lib/cardano/tx";
import {
  contactName,
  listContacts,
  removeContact,
  saveContact,
  type Contact,
  type ContactInput,
} from "../lib/app/contacts";
import { friendlyError } from "../lib/app/errors";
import {
  MIN_ACCOUNT_PASSWORD,
  MIN_PASSPHRASE,
  useCloudVault,
  type CloudVault,
} from "../lib/app/cloud";
import AdminDashboard from "./AdminDashboard";
import type { Locale } from "../i18n";
import { localizePath } from "../i18n";
import { I18nProvider, useI18n } from "../i18n/context";

const inputClass =
  "field-neon w-full min-h-11 rounded-xl px-3 py-2 text-base text-ink placeholder:text-faint";

const primaryButton =
  "btn-neon inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-money px-3 py-2 text-sm font-semibold text-void transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40";

const ghostButton =
  "btn-ghost-neon inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-muted transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40";

const iconButton =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-muted transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

// Input de contraseña con botón para alternar entre texto y puntos.
function PasswordField(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  minLength?: number;
  placeholder?: string;
}) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  const id = useId();

  return (
    <div>
      <label htmlFor={id} className="text-xs text-faint">
        {props.label}
      </label>
      <div className="relative mt-1">
        <input
          id={id}
          type={visible ? "text" : "password"}
          required
          minLength={props.minLength}
          className={inputClass + " pr-12"}
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
          autoComplete={props.autoComplete}
          placeholder={props.placeholder}
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          aria-label={visible ? t.login.hidePassword : t.login.showPassword}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? (
            <EyeSlashIcon size={18} aria-hidden="true" />
          ) : (
            <EyeIcon size={18} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

const formatPercent = (bps: number, locale: Locale): string => {
  const value = (bps / 100).toFixed(2);
  return locale === "es" ? value.replace(".", ",") : value;
};

function LanguageSwitch(props: { locale: Locale; alternateHref: string }) {
  const { t } = useI18n();
  const order: Locale[] = ["es", "en"];

  return (
    <div className="lang-switch" role="group" aria-label={t.switch.language} data-language-switch>
      {order.map((code) =>
        code === props.locale ? (
          <span key={code} className="lang-switch-item is-active" aria-current="true">
            {code.toUpperCase()}
          </span>
        ) : (
          <a
            key={code}
            className="lang-switch-item"
            href={props.alternateHref}
            hrefLang={code}
            lang={code}
            aria-label={t.switch.to}
            onClick={() => {
              try {
                window.localStorage.setItem("caudal:locale", code);
              } catch {
                // Storage bloqueado: la preferencia vale solo para esta navegación.
              }
            }}
          >
            {code.toUpperCase()}
          </a>
        ),
      )}
    </div>
  );
}

export default function AppShell(props: { locale: Locale; alternateHref: string }) {
  return (
    <I18nProvider locale={props.locale}>
      <Shell alternateHref={props.alternateHref} />
    </I18nProvider>
  );
}

function Shell(props: { alternateHref: string }) {
  const { locale, t } = useI18n();
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [pendingRole, setPendingRole] = useState<Session | null>(null);
  const [wallets, setWallets] = useState<WalletOption[]>([]);
  const [accounts, setAccounts] = useState<LocalAccount[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());

  const store = useStreams(session, locale);
  const cloud = useCloudVault(locale);

  useEffect(() => {
    setWallets(listWallets());
    setAccounts(listLocalAccounts());
    setContacts(listContacts());
    setEmployees(listEmployees());
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isAdmin = session?.roles.includes("admin") ?? false;

  const visible = useMemo(() => {
    if (!session || !role) return [];
    return store.streams.filter((stream) => {
      if (role === "admin") return true;
      if (role === "empresa") return stream.sender === session.pkh;
      return stream.recipient === session.pkh;
    });
  }, [store.streams, session, role]);

  const totals = useMemo(() => streamTotals(visible, now), [visible, now]);

  // El uso de la cuenta se elige una vez y se recuerda por wallet. El admin es
  // la única excepción: su rol sale de la configuración.
  const enter = (next: Session): void => {
    if (next.roles.includes("admin")) {
      setSession(next);
      setRole("admin");
      return;
    }
    const purpose = preferredRole(next.pkh);
    if (purpose) {
      setSession(next);
      setRole(purpose);
      return;
    }
    setSession(null);
    setRole(null);
    setPendingRole(next);
  };

  const choosePurpose = (purpose: "empresa" | "trabajador"): void => {
    if (!pendingRole) return;
    rememberRole(pendingRole.pkh, purpose);
    setSession(pendingRole);
    setRole(purpose);
    setPendingRole(null);
  };

  const signIn = async (name: string): Promise<void> => {
    setConnecting(name);
    setLoginError(null);
    try {
      enter(await connectWallet(name));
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
      enter(await connectLocalAccount(account));
    } catch (error) {
      setLoginError(friendlyError(error));
    } finally {
      setConnecting(null);
    }
  };

  const addAccount = (label: string, words: string): void => {
    setAccounts(saveLocalAccount(label, words));
    setLoginError(null);
  };

  const editAccount = (id: string, label: string, words: string): void => {
    setAccounts(updateLocalAccount(id, label, words));
    setLoginError(null);
  };

  const dropAccount = (id: string): void => {
    setAccounts(removeLocalAccount(id));
  };

  const upsertContact = (input: ContactInput): void => {
    setContacts(saveContact(input));
  };

  const updateEmployees = (next: Employee[]): void => {
    setEmployees(saveEmployees(next));
  };

  const dropContact = (id: string): void => {
    setContacts(removeContact(id));
  };

  const importLocalAccounts = async (): Promise<void> => {
    const local = listLocalAccounts();
    const imported = await cloud.importLocal(local);
    if (!imported) return;
    local.forEach((account) => removeLocalAccount(account.id));
    setAccounts(listLocalAccounts());
  };

  if (pendingRole) {
    return (
      <PurposePrompt
        session={pendingRole}
        onChoose={choosePurpose}
        onCancel={() => setPendingRole(null)}
        alternateHref={props.alternateHref}
      />
    );
  }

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
        alternateHref={props.alternateHref}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-6 sm:py-8">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <a
            href={localizePath("/", locale)}
            className="inline-flex items-center rounded-full transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <CaudalLogo markClassName="h-6 w-6" />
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
              <p className="hidden text-sm font-semibold text-ink sm:block">
                {t.header.walletConnected}
              </p>
            </div>
          </div>
          <LanguageSwitch locale={locale} alternateHref={props.alternateHref} />
          <button
            type="button"
            className={ghostButton}
            onClick={() => {
              setSession(null);
              setRole(null);
              setPendingRole(null);
            }}
            aria-label={t.header.signOut}
          >
            <SignOutIcon size={16} aria-hidden="true" />
            <span className="hidden sm:inline">{t.header.signOut}</span>
          </button>
        </div>
      </header>

      <nav
        className="-mx-6 mt-6 flex gap-2 overflow-x-auto px-6 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
        aria-label={t.header.rolesNav}
      >
        {!role ? (
          <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-sm text-faint">
            {t.header.detecting}
          </span>
        ) : (
          <>
            <span
              aria-current="page"
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-money/40 bg-money/10 px-3 py-2 text-sm font-semibold text-money"
            >
              {role === "admin" ? (
                <ShieldCheckIcon size={16} aria-hidden="true" />
              ) : role === "empresa" ? (
                <BuildingsIcon size={16} aria-hidden="true" />
              ) : (
                <UserIcon size={16} aria-hidden="true" />
              )}
              {t.roles[role]}
            </span>
            {isAdmin ? null : (
              <button type="button" className={ghostButton} onClick={() => setPendingRole(session)}>
                {t.purpose.change}
              </button>
            )}
          </>
        )}
        <span className="ml-auto hidden self-center text-xs text-faint sm:inline">
          {t.header.permissions}
        </span>
      </nav>

      {store.missing.length > 0 ? (
        <p className="mt-6 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
          {t.header.missingConfig(store.missing.join(", "))} <code className="text-warn">.env</code>
          .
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
              <summary className="cursor-pointer text-xs opacity-80">
                {t.header.technicalDetail}
              </summary>
              <pre className="mt-2 whitespace-pre-wrap break-words text-xs opacity-80">
                {store.errorDetail}
              </pre>
            </details>
          ) : null}
          <button
            type="button"
            className={ghostButton + " mt-3"}
            onClick={() => void store.refresh()}
            disabled={store.loading}
          >
            {t.header.retry}
          </button>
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

      <p className="mt-4 text-xs text-faint text-pretty">{t.dashboard.privacy}</p>

      {role === "admin" ? (
        <AdminDashboard
          streams={store.streams}
          now={now}
          scriptAddress={store.scriptAddress}
          nftPolicyId={store.nftPolicyId}
          paused={store.paused}
          onRefresh={store.refresh}
          session={session}
        />
      ) : (
        <>
          <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="neon-frame col-span-2 rounded-2xl p-4 sm:col-span-1">
              <p className="text-xs text-faint">{t.dashboard.availableNow}</p>
              <p className="glow-money mt-1 text-3xl font-semibold text-money sm:text-2xl">
                {formatAda(totals.available, locale)} ADA
              </p>
              <p className="mt-1 inline-flex rounded-full border border-warn/40 bg-warn/10 px-2 py-0.5 text-[10px] font-semibold text-warn">
                {t.dashboard.testBadge}
              </p>
            </div>
            <div className="neon-frame rounded-2xl p-4">
              <p className="text-xs text-faint">{t.dashboard.activeStreams}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{totals.active}</p>
              <p className="text-xs text-faint">
                {t.dashboard.feeAtOpen(`${formatPercent(config.createFeeBps, locale)} %`)}
              </p>
            </div>
            <div className="neon-frame rounded-2xl p-4">
              <p className="text-xs text-faint">{t.dashboard.creationFee}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
                {formatAda(totals.fee, locale)} ADA
              </p>
              <p className="text-xs text-faint">
                {store.paused === null
                  ? t.dashboard.pauseUnknown
                  : store.paused
                    ? t.dashboard.pausePaused
                    : t.dashboard.pauseActive}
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
                <>
                  <CreateForm
                    onCreate={store.create}
                    pending={store.pending === "create"}
                    disabled={store.missing.length > 0 || store.paused === true}
                    paused={store.paused === true}
                    contacts={contacts}
                    employees={employees}
                  />
                  <PayrollRoster employees={employees} onChange={updateEmployees} />
                  <ContactsPanel
                    contacts={contacts}
                    onSave={upsertContact}
                    onRemove={dropContact}
                  />
                </>
              ) : null}
              {role === "trabajador" ? (
                <div className="neon-frame rounded-2xl p-6">
                  <h2 className="text-lg font-semibold text-ink">{t.worker.title}</h2>
                  <p className="mt-2 text-sm text-muted text-pretty">{t.worker.body}</p>
                  <p className="mt-4 text-xs text-faint">
                    {store.streams.length === 0
                      ? t.worker.noStreams
                      : t.worker.streamsFor(visible.length)}
                  </p>
                </div>
              ) : null}
              {role === "trabajador" ? (
                <PayrollPassport
                  session={session}
                  scriptAddress={store.scriptAddress}
                  nftPolicyId={store.nftPolicyId}
                />
              ) : null}
            </div>

            <div className="min-w-0 space-y-3">
              {role === "empresa" && store.pendingCreate ? (
                <PendingStreamCard pending={store.pendingCreate} now={now} />
              ) : null}
              {(store.loading && !store.pendingCreate) || role === null ? (
                <div className="space-y-3" aria-busy="true">
                  <div className="neon-frame h-40 rounded-2xl motion-safe:animate-pulse" />
                  <div className="neon-frame h-40 rounded-2xl motion-safe:animate-pulse" />
                </div>
              ) : visible.length === 0 && !store.pendingCreate ? (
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
                    progress={store.pending === stream.id ? store.progress : null}
                    updatedAt={store.updatedAt}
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

// El uso de una wallet se pregunta una sola vez. Después la app muestra
// únicamente el panel elegido.
function PurposePrompt(props: {
  session: Session;
  onChoose: (role: "empresa" | "trabajador") => void;
  onCancel: () => void;
  alternateHref: string;
}) {
  const { locale, t } = useI18n();
  const purposeButton =
    "neon-frame flex min-h-28 w-full flex-col items-start gap-1 rounded-2xl p-4 text-left transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10 sm:py-12">
      <div className="flex items-center justify-between gap-3">
        <a
          href={localizePath("/", locale)}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span aria-hidden="true">←</span>
          <CaudalLogo markClassName="h-4 w-4" />
        </a>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-neon/80">
            preprod
          </span>
          <LanguageSwitch locale={locale} alternateHref={props.alternateHref} />
        </div>
      </div>

      <section className="neon-frame neon-frame-2 mt-8 rounded-3xl p-6 sm:p-8">
        <div className="flex items-center gap-2 text-xs text-faint">
          <WalletIcon size={14} aria-hidden="true" />
          {shortAddress(props.session.address)}
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          {t.purpose.title}
        </h1>
        <p className="mt-2 text-sm text-muted text-pretty">{t.purpose.body}</p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button type="button" className={purposeButton} onClick={() => props.onChoose("empresa")}>
            <BuildingsIcon size={22} className="text-money" aria-hidden="true" />
            <span className="text-base font-semibold text-ink">{t.purpose.pay}</span>
            <span className="text-xs font-normal text-muted text-pretty">{t.purpose.payHint}</span>
          </button>
          <button
            type="button"
            className={purposeButton}
            onClick={() => props.onChoose("trabajador")}
          >
            <UserIcon size={22} className="text-money" aria-hidden="true" />
            <span className="text-base font-semibold text-ink">{t.purpose.collect}</span>
            <span className="text-xs font-normal text-muted text-pretty">
              {t.purpose.collectHint}
            </span>
          </button>
        </div>

        <button type="button" className={ghostButton + " mt-4"} onClick={props.onCancel}>
          {t.purpose.cancel}
        </button>
      </section>
    </div>
  );
}

function Login(props: {
  wallets: WalletOption[];
  accounts: LocalAccount[];
  cloud: CloudVault;
  connecting: string | null;
  error: string | null;
  onConnect: (name: string) => Promise<void>;
  onConnectLocal: (account: LocalAccount) => Promise<void>;
  onSaveLocal: (label: string, words: string) => void;
  onUpdateLocal: (id: string, label: string, words: string) => void;
  onRemoveLocal: (id: string) => void;
  onImportLocal: () => Promise<void>;
  alternateHref: string;
}) {
  const { locale, t } = useI18n();
  const [editing, setEditing] = useState<{ scope: "local" | "cloud"; id: string | null } | null>(
    null,
  );
  const [label, setLabel] = useState("");
  const [words, setWords] = useState("");
  const [accountError, setAccountError] = useState<string | null>(null);
  const [testOnly, setTestOnly] = useState(false);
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
  };

  const startAdd = (scope: "local" | "cloud"): void => {
    setEditing({ scope, id: null });
    setLabel("");
    setWords("");
    setAccountError(null);
    setTestOnly(false);
  };

  const startEdit = (scope: "local" | "cloud", account: LocalAccount): void => {
    setEditing({ scope, id: account.id });
    setLabel(account.label);
    setWords(account.words);
    setAccountError(null);
    setTestOnly(false);
  };

  const saveAccount = async (): Promise<void> => {
    if (!editing) return;
    if (!testOnly) {
      setAccountError(t.login.confirmError);
      return;
    }
    setAccountError(null);
    try {
      if (editing.scope === "local") {
        if (editing.id) props.onUpdateLocal(editing.id, label, words);
        else props.onSaveLocal(label, words);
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
        setNotice(`${t.login.resetSentBefore}${email}${t.login.resetSentAfter}`);
      }
    });
  };

  const savePassword = (): void => {
    if (password !== confirmPassword) {
      setRecoveryError(t.login.passwordsDontMatch);
      return;
    }
    setRecoveryError(null);
    void props.cloud.updatePassword(password).then((ok) => {
      if (!ok) return;
      setPassword("");
      setConfirmPassword("");
      setNotice(t.login.passwordUpdated);
    });
  };

  const submitPassword: NonNullable<ComponentProps<"form">["onSubmit"]> = (event) => {
    event.preventDefault();
    savePassword();
  };

  const passwordFields = () => (
    <>
      <PasswordField
        label={t.login.newPassword}
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        minLength={MIN_ACCOUNT_PASSWORD}
      />
      <PasswordField
        label={t.login.repeatPassword}
        value={confirmPassword}
        onChange={setConfirmPassword}
        autoComplete="new-password"
        minLength={MIN_ACCOUNT_PASSWORD}
      />
      {recoveryError ? (
        <p className="text-sm text-danger" role="alert">
          {recoveryError}
        </p>
      ) : null}
    </>
  );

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
        {editing?.id ? t.login.editAccount : t.login.newAccount}
      </p>
      <label className="block">
        <span className="text-xs text-faint">{t.login.name}</span>
        <input
          className={inputClass + " mt-1"}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder={t.login.namePlaceholder}
          autoComplete="off"
        />
      </label>
      <label className="block">
        <span className="text-xs text-faint">{t.login.seed}</span>
        <textarea
          className={inputClass + " mt-1 resize-none"}
          value={words}
          onChange={(event) => setWords(event.target.value)}
          placeholder={t.login.seedPlaceholder}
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
        <span>{t.login.confirmTest}</span>
      </label>
      {accountError ? (
        <p className="text-sm text-danger" role="alert">
          {accountError}
        </p>
      ) : null}
      <p className="text-xs text-warn text-pretty">{t.login.warning}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          className={primaryButton}
          disabled={props.connecting !== null || !testOnly}
        >
          {editing?.id ? t.login.saveChanges : t.login.addAccount}
        </button>
        <button type="button" className={ghostButton} onClick={resetForm}>
          {t.login.cancel}
        </button>
      </div>
    </form>
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-10 sm:py-12">
      <div className="flex items-center justify-between gap-3">
        <a
          href={localizePath("/", locale)}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted transition duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span aria-hidden="true">←</span>
          <CaudalLogo markClassName="h-4 w-4" />
        </a>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-neon/80">
            preprod
          </span>
          <LanguageSwitch locale={locale} alternateHref={props.alternateHref} />
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="neon-frame neon-frame-2 relative overflow-hidden rounded-3xl p-6 lg:col-span-5">
          <h1 className="text-3xl font-semibold tracking-tight text-balance lg:text-4xl">
            {t.login.title}
          </h1>
          <p className="mt-3 text-base text-muted text-pretty">{t.login.body}</p>
        </div>

        <div className="neon-frame rounded-3xl p-6 lg:col-span-7">
          <div className="flex items-center gap-2">
            <WalletIcon size={18} className="text-money" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-ink">{t.login.walletTitle}</h2>
          </div>

          {props.wallets.length === 0 ? (
            <div className="neon-frame neon-frame-2 mt-4 rounded-2xl p-4">
              <p className="text-sm text-muted text-pretty">{t.login.noWallets}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a
                  href="https://www.lace.io"
                  target="_blank"
                  rel="noreferrer"
                  className={ghostButton}
                >
                  {t.login.download("Lace")}
                </a>
                <a
                  href="https://eternl.io"
                  target="_blank"
                  rel="noreferrer"
                  className={ghostButton}
                >
                  {t.login.download("Eternl")}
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
                    {props.connecting === wallet.name ? t.login.connecting : wallet.name}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs text-faint text-pretty">{t.login.accountPick}</p>
            </>
          )}

          {props.error ? (
            <p className="mt-4 text-sm text-danger" role="alert">
              {props.error}
            </p>
          ) : null}
        </div>

        {props.cloud.configured ? (
          <div className="neon-frame rounded-3xl p-6 lg:col-span-7">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CloudIcon size={18} className="text-money" aria-hidden="true" />
                <h2 className="text-lg font-semibold text-ink">{t.login.cloudTitle}</h2>
              </div>
              {props.cloud.status === "unlocked" ? (
                <button type="button" className={ghostButton} onClick={() => props.cloud.lock()}>
                  <LockKeyIcon size={16} aria-hidden="true" />
                  {t.login.lock}
                </button>
              ) : null}
            </div>
            <p className="mt-2 text-sm text-muted text-pretty">{t.login.cloudBody}</p>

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
                onSubmit={submitPassword}
                className="neon-frame neon-frame-2 mt-4 space-y-3 rounded-2xl p-4"
              >
                <p className="text-sm font-semibold text-ink">{t.login.resetTitle}</p>
                {passwordFields()}
                <button type="submit" className={primaryButton} disabled={props.cloud.busy}>
                  <LockOpenIcon size={16} aria-hidden="true" />
                  {props.cloud.busy ? t.login.saving : t.login.savePassword}
                </button>
                <p className="text-xs text-faint text-pretty">
                  {t.login.resetPasswordHint(MIN_ACCOUNT_PASSWORD)}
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
                    {t.login.signIn}
                  </button>
                  <button
                    type="button"
                    className={authMode === "signUp" ? primaryButton : ghostButton}
                    aria-pressed={authMode === "signUp"}
                    onClick={() => switchAuth("signUp")}
                  >
                    <UserPlusIcon size={16} aria-hidden="true" />
                    {t.login.signUp}
                  </button>
                  <button
                    type="button"
                    className={authMode === "link" ? primaryButton : ghostButton}
                    aria-pressed={authMode === "link"}
                    onClick={() => switchAuth("link")}
                  >
                    <EnvelopeSimpleIcon size={16} aria-hidden="true" />
                    {t.login.emailLink}
                  </button>
                </div>

                {authMode === "link" ? (
                  linkSent ? (
                    <div className="neon-frame neon-frame-2 mt-4 rounded-2xl p-4">
                      <p className="text-sm text-muted text-pretty">
                        {t.login.linkSentBefore}
                        <span className="text-ink">{email}</span>
                        {t.login.linkSentAfter}
                      </p>
                      <button
                        type="button"
                        className={ghostButton + " mt-3"}
                        onClick={() => setLinkSent(false)}
                      >
                        {t.login.useOtherEmail}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={submitLink} className="mt-4 space-y-3">
                      <label className="block">
                        <span className="text-xs text-faint">{t.login.email}</span>
                        <input
                          type="email"
                          required
                          className={inputClass + " mt-1"}
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          placeholder={t.login.emailPlaceholder}
                          autoComplete="email"
                        />
                      </label>
                      <button type="submit" className={primaryButton} disabled={props.cloud.busy}>
                        <EnvelopeSimpleIcon size={16} aria-hidden="true" />
                        {props.cloud.busy ? t.login.sending : t.login.sendLink}
                      </button>
                      <p className="text-xs text-faint text-pretty">{t.login.linkHint}</p>
                    </form>
                  )
                ) : authMode === "reset" ? (
                  <form onSubmit={submitReset} className="mt-4 space-y-3">
                    <label className="block">
                      <span className="text-xs text-faint">{t.login.email}</span>
                      <input
                        type="email"
                        required
                        className={inputClass + " mt-1"}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder={t.login.emailPlaceholder}
                        autoComplete="email"
                      />
                    </label>
                    <button type="submit" className={primaryButton} disabled={props.cloud.busy}>
                      <EnvelopeSimpleIcon size={16} aria-hidden="true" />
                      {props.cloud.busy ? t.login.sending : t.login.sendResetLink}
                    </button>
                    <button
                      type="button"
                      className={ghostButton}
                      onClick={() => switchAuth("signIn")}
                    >
                      {t.login.backToSignIn}
                    </button>
                    <p className="text-xs text-faint text-pretty">{t.login.resetHint}</p>
                  </form>
                ) : (
                  <form
                    onSubmit={authMode === "signIn" ? submitSignIn : submitSignUp}
                    className="mt-4 space-y-3"
                  >
                    <label className="block">
                      <span className="text-xs text-faint">{t.login.email}</span>
                      <input
                        type="email"
                        required
                        className={inputClass + " mt-1"}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder={t.login.emailPlaceholder}
                        autoComplete="email"
                      />
                    </label>
                    <PasswordField
                      label={t.login.accountPassword}
                      value={password}
                      onChange={setPassword}
                      minLength={authMode === "signUp" ? MIN_ACCOUNT_PASSWORD : undefined}
                      autoComplete={authMode === "signIn" ? "current-password" : "new-password"}
                    />
                    <button type="submit" className={primaryButton} disabled={props.cloud.busy}>
                      {authMode === "signIn" ? (
                        <SignInIcon size={16} aria-hidden="true" />
                      ) : (
                        <UserPlusIcon size={16} aria-hidden="true" />
                      )}
                      {props.cloud.busy
                        ? authMode === "signIn"
                          ? t.login.entering
                          : t.login.creating
                        : authMode === "signIn"
                          ? t.login.enter
                          : t.login.create}
                    </button>
                    <p className="text-xs text-faint text-pretty">
                      {authMode === "signIn"
                        ? t.login.signInHint
                        : t.login.signUpHint(MIN_ACCOUNT_PASSWORD)}
                    </p>
                    {authMode === "signIn" ? (
                      <a
                        href={localizePath("/forgot-password", locale)}
                        className="text-xs text-faint underline underline-offset-4 hover:text-ink"
                      >
                        {t.login.forgotPassword}
                      </a>
                    ) : null}
                  </form>
                )}
              </div>
            ) : props.cloud.status === "locked" ? (
              <>
                <form onSubmit={submitUnlock} className="mt-4 space-y-3">
                  <p className="text-sm text-muted">
                    {t.login.session}: <span className="text-ink">{props.cloud.email}</span>
                  </p>
                  <PasswordField
                    label={t.login.vaultPassword}
                    value={passphrase}
                    onChange={setPassphrase}
                    autoComplete="current-password"
                  />
                  <p className="text-xs text-faint text-pretty">
                    {t.login.vaultHint(MIN_PASSPHRASE)}
                  </p>
                  {passphrase.length > 0 ? (
                    <p
                      className={
                        passphrase.length >= MIN_PASSPHRASE
                          ? "text-xs text-money"
                          : "text-xs text-warn"
                      }
                    >
                      {passphrase.length >= MIN_PASSPHRASE
                        ? t.login.lengthOk
                        : t.login.missingChars(MIN_PASSPHRASE - passphrase.length)}
                    </p>
                  ) : null}
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button type="submit" className={primaryButton} disabled={props.cloud.busy}>
                      <LockOpenIcon size={16} aria-hidden="true" />
                      {props.cloud.busy ? t.login.unlocking : t.login.unlock}
                    </button>
                    <a href={localizePath("/change-password", locale)} className={ghostButton}>
                      {t.login.definePassword}
                    </a>
                    <button type="button" className={ghostButton} onClick={signOut}>
                      {t.login.exit}
                    </button>
                  </div>
                  <p className="text-xs text-faint text-pretty">{t.login.vaultFirstTime}</p>
                </form>
              </>
            ) : (
              <div className="mt-4">
                <p className="text-sm text-muted">
                  {t.login.session}: <span className="text-ink">{props.cloud.email}</span>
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
                            {props.connecting === account.id ? t.login.connecting : account.label}
                          </span>
                        </button>
                        <button
                          type="button"
                          className={ghostButton + " px-3"}
                          aria-label={t.login.editAria(account.label)}
                          onClick={() => startEdit("cloud", account)}
                        >
                          <PencilSimpleIcon size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className={ghostButton + " px-3"}
                          aria-label={t.login.deleteAria(account.label)}
                          onClick={() => void props.cloud.remove(account.id)}
                        >
                          <TrashIcon size={16} aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-faint">{t.login.noCloudAccounts}</p>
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
                      {t.login.addAccount}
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
                      {t.login.importLocal(props.accounts.length)}
                    </button>
                  ) : null}
                  <a href={localizePath("/change-password", locale)} className={ghostButton}>
                    {t.login.definePassword}
                  </a>
                  <button type="button" className={ghostButton} onClick={signOut}>
                    {t.login.exit}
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

        <div
          className={
            "neon-frame rounded-3xl p-6 " +
            (props.cloud.configured ? "lg:col-span-5" : "lg:col-span-7")
          }
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <KeyIcon size={18} className="text-money" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-ink">{t.login.localTitle}</h2>
            </div>
            {editing?.scope !== "local" ? (
              <button
                type="button"
                className={ghostButton}
                onClick={() => startAdd("local")}
                disabled={props.connecting !== null}
              >
                {t.login.add}
              </button>
            ) : null}
          </div>

          <p className="mt-2 text-sm text-muted text-pretty">{t.login.localBody}</p>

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
                    aria-label={t.login.editAria(account.label)}
                    onClick={() => startEdit("local", account)}
                  >
                    <PencilSimpleIcon size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={ghostButton + " px-3"}
                    aria-label={t.login.deleteAria(account.label)}
                    onClick={() => props.onRemoveLocal(account.id)}
                  >
                    <TrashIcon size={16} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-faint">{t.login.noLocalAccounts}</p>
          )}

          {editing?.scope === "local" ? accountForm() : null}
        </div>
      </div>

      {!isChainReady() ? (
        <p className="mt-4 text-xs text-warn text-pretty">{t.login.chainMissing}</p>
      ) : null}
    </div>
  );
}

// ------------------------------ COMPONENTS ------------------------------------

function CreateForm(props: {
  onCreate: (input: {
    recipientAddress: string;
    totalLovelace: number;
    days: number;
  }) => Promise<void>;
  pending: boolean;
  disabled: boolean;
  paused: boolean;
  contacts: Contact[];
  employees: Employee[];
}) {
  const { locale, t } = useI18n();
  const [recipient, setRecipient] = useState("");
  const [selectedContact, setSelectedContact] = useState("");
  const [selectedEmployee, setSelectedEmployee] = useState("");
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
    if (props.disabled || props.paused) return;
    const address = recipient.trim();
    const ada = Number(amount.replace(",", "."));
    const duration = Number(days);

    if (address.length < 10) {
      setError(t.create.recipientRequired);
      return;
    }
    try {
      deserializeAddress(address);
    } catch {
      setError(t.create.recipientInvalid);
      return;
    }
    if (!Number.isFinite(ada) || ada < toAda(MIN_STREAM_LOVELACE)) {
      setError(t.create.amountMinimum);
      return;
    }
    const totalLovelace = toLovelace(ada);
    if (!Number.isSafeInteger(totalLovelace) || totalLovelace > MAX_STREAM_LOVELACE) {
      setError(t.create.amountMaximum(formatAda(MAX_STREAM_LOVELACE, locale)));
      return;
    }
    if (!Number.isFinite(duration) || duration < 1 || duration > 365) {
      setError(t.create.durationRange);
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
      <h2 className="text-lg font-semibold text-ink">{t.create.title}</h2>
      <p className="mt-1 text-sm text-muted text-pretty">{t.create.body}</p>

      <div className="mt-6 space-y-4">
        {props.contacts.length > 0 ? (
          <label className="block">
            <span className="text-xs text-faint">{t.contacts.use}</span>
            <select
              className={inputClass + " mt-1"}
              value={selectedContact}
              onChange={(event) => {
                const id = event.target.value;
                setSelectedContact(id);
                setSelectedEmployee("");
                const contact = props.contacts.find((item) => item.id === id);
                if (contact) setRecipient(contact.address);
              }}
            >
              <option value="">{t.contacts.choose}</option>
              {props.contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contactName(contact)}
                  {contact.account ? ` · ${contact.account}` : ""}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {props.employees.length > 0 ? (
          <label className="block">
            <span className="text-xs text-faint">{t.contacts.useEmployee}</span>
            <select
              className={inputClass + " mt-1"}
              value={selectedEmployee}
              onChange={(event) => {
                const id = event.target.value;
                setSelectedEmployee(id);
                setSelectedContact("");
                const employee = props.employees.find((item) => item.id === id);
                if (employee) {
                  setRecipient(employee.address);
                  setAmount(String(toAda(employee.amountLovelace)));
                  setDays(String(employee.days));
                }
              }}
            >
              <option value="">{t.contacts.chooseEmployee}</option>
              {props.employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.name} · {formatAda(employee.amountLovelace, locale)} ADA ·{" "}
                  {employee.days} d
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="block">
          <span className="text-xs text-faint">{t.create.recipientLabel}</span>
          <input
            className={inputClass + " mt-1"}
            value={recipient}
            onChange={(event) => {
              setRecipient(event.target.value);
              setSelectedContact("");
              setSelectedEmployee("");
            }}
            placeholder="addr_test1…"
            autoComplete="off"
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs text-faint">{t.create.amountLabel}</span>
            <input
              className={inputClass + " mt-1"}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              inputMode="decimal"
            />
          </label>
          <label className="block">
            <span className="text-xs text-faint">{t.create.daysLabel}</span>
            <input
              className={inputClass + " mt-1"}
              value={days}
              onChange={(event) => setDays(event.target.value)}
              inputMode="numeric"
            />
          </label>
        </div>
        <p className="text-xs text-faint">
          {totalLovelace > 0 && createFee > 0
            ? t.create.fee(formatAda(createFee, locale), formatPercent(config.createFeeBps, locale))
            : t.create.noFee}
        </p>
        <p className="text-xs text-faint">{t.create.max(formatAda(MAX_STREAM_LOVELACE, locale))}</p>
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
        {props.pending ? t.create.signing : t.create.submit}
      </button>

      {props.disabled ? (
        <p className="mt-3 text-xs text-warn text-pretty">{t.create.disabledHint}</p>
      ) : null}
      {props.paused ? (
        <p className="mt-3 text-xs text-warn text-pretty">{t.create.pausedNote}</p>
      ) : null}
    </form>
  );
}

type ContactDraft = {
  id: string | null;
  firstName: string;
  lastName: string;
  account: string;
  address: string;
};

const EMPTY_CONTACT: ContactDraft = {
  id: null,
  firstName: "",
  lastName: "",
  account: "",
  address: "",
};

// Destinatarios frecuentes de la empresa. Se guardan en este navegador y se
// reutilizan desde el formulario de apertura de streams.
function ContactsPanel(props: {
  contacts: Contact[];
  onSave: (input: ContactInput) => void;
  onRemove: (id: string) => void;
}) {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ContactDraft>(EMPTY_CONTACT);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const sorted = useMemo(
    () => [...props.contacts].sort((a, b) => contactName(a).localeCompare(contactName(b), locale)),
    [props.contacts, locale],
  );

  const startAdd = (): void => {
    setDraft(EMPTY_CONTACT);
    setError(null);
    setSaved(false);
    setOpen(true);
  };

  const startEdit = (contact: Contact): void => {
    setDraft({ ...contact });
    setError(null);
    setSaved(false);
    setOpen(true);
  };

  const close = (): void => {
    setOpen(false);
    setDraft(EMPTY_CONTACT);
    setError(null);
  };

  const submit: NonNullable<ComponentProps<"form">["onSubmit"]> = (event) => {
    event.preventDefault();
    const address = draft.address.trim();
    if (!draft.firstName.trim() || !draft.lastName.trim() || !address) {
      setError(t.contacts.required);
      return;
    }
    try {
      deserializeAddress(address);
    } catch {
      setError(t.contacts.invalidAddress);
      return;
    }
    props.onSave({
      id: draft.id ?? undefined,
      firstName: draft.firstName,
      lastName: draft.lastName,
      account: draft.account,
      address,
    });
    setError(null);
    setSaved(true);
    close();
  };

  const remove = (contact: Contact): void => {
    props.onRemove(contact.id);
    if (draft.id === contact.id) close();
  };

  return (
    <section className="neon-frame rounded-2xl p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">{t.contacts.title}</h2>
          <p className="mt-1 text-sm text-muted text-pretty">{t.contacts.body}</p>
        </div>
        <button type="button" className={ghostButton} onClick={startAdd}>
          <UserPlusIcon size={16} aria-hidden="true" />
          {t.contacts.add}
        </button>
      </div>

      {saved ? (
        <p
          className="mt-4 rounded-xl border border-money/40 bg-money/10 px-3 py-2 text-sm text-money"
          role="status"
        >
          {t.contacts.saved}
        </p>
      ) : null}

      {open ? (
        <form
          onSubmit={(event) => void submit(event)}
          className="mt-4 space-y-3 rounded-xl border border-line bg-surface-2 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-faint">{t.contacts.firstName}</span>
              <input
                className={inputClass + " mt-1"}
                value={draft.firstName}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, firstName: event.target.value }))
                }
                autoComplete="off"
              />
            </label>
            <label className="block">
              <span className="text-xs text-faint">{t.contacts.lastName}</span>
              <input
                className={inputClass + " mt-1"}
                value={draft.lastName}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, lastName: event.target.value }))
                }
                autoComplete="off"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs text-faint">{t.contacts.account}</span>
            <input
              className={inputClass + " mt-1"}
              value={draft.account}
              onChange={(event) => setDraft((prev) => ({ ...prev, account: event.target.value }))}
              placeholder={t.contacts.accountPlaceholder}
              autoComplete="off"
            />
          </label>
          <label className="block">
            <span className="text-xs text-faint">{t.contacts.address}</span>
            <input
              className={inputClass + " mt-1"}
              value={draft.address}
              onChange={(event) => setDraft((prev) => ({ ...prev, address: event.target.value }))}
              placeholder={t.contacts.addressPlaceholder}
              autoComplete="off"
            />
          </label>
          {error ? (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton}>
              {t.contacts.save}
            </button>
            <button type="button" className={ghostButton} onClick={close}>
              {t.contacts.cancel}
            </button>
          </div>
        </form>
      ) : null}

      {sorted.length === 0 ? (
        <p className="mt-4 text-sm text-faint">{t.contacts.empty}</p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {sorted.map((contact) => {
            const name = contactName(contact);
            return (
              <li key={contact.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{name}</p>
                  <p className="truncate text-xs text-faint">
                    {contact.account || t.contacts.noAccount}
                  </p>
                  <p className="truncate text-xs text-muted">{shortAddress(contact.address)}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    className={iconButton}
                    aria-label={t.contacts.editAria(name)}
                    onClick={() => startEdit(contact)}
                  >
                    <PencilSimpleIcon size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={iconButton}
                    aria-label={t.contacts.deleteAria(name)}
                    onClick={() => remove(contact)}
                  >
                    <TrashIcon size={16} aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function PendingStreamCard(props: { pending: PendingCreate; now: number }) {
  const { locale, t } = useI18n();
  const { pending } = props;
  const phase =
    pending.phase === "signing"
      ? t.create.pendingSigning
      : pending.phase === "submitting"
        ? t.create.pendingSubmitting
        : t.create.pendingIndexing;

  return (
    <article
      className="neon-frame rounded-2xl border-dashed border-accent/30 p-4"
      role="status"
      aria-live="polite"
      data-testid="pending-stream"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-faint">{t.create.pendingKicker}</p>
          <p className="mt-0.5 text-sm font-semibold text-ink">{t.create.pendingTitle}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs text-accent">
          <CircleNotchIcon size={14} className="motion-safe:animate-spin" aria-hidden="true" />
          {phase}
        </span>
      </header>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs text-faint">{t.create.pendingAmount}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-ink">
            {formatAda(pending.total, locale)} ADA
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-faint">{t.create.pendingRecipient}</p>
          <p className="mt-1 truncate text-sm text-ink">{pending.recipient.slice(0, 10)}…</p>
        </div>
        <div>
          <p className="text-xs text-faint">{t.create.pendingEnds}</p>
          <p className="mt-1 text-sm text-ink">{formatDuration(pending.end - props.now)}</p>
        </div>
      </div>

      <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
        <div className="h-full w-1/3 rounded-full bg-accent motion-safe:animate-pulse" />
      </div>
      <p className="mt-3 text-xs text-faint text-pretty">{t.create.pendingHint}</p>
    </article>
  );
}

function StreamCard(props: {
  stream: ViewStream;
  now: number;
  role: Role;
  paused: boolean;
  pending: boolean;
  progress: string | null;
  updatedAt: number | null;
  onClaim: () => void;
  onCancel: () => void;
}) {
  const { locale, t } = useI18n();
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
    (now >= stream.end || available >= MIN_PAYOUT_LOVELACE) &&
    isChainReady();
  const canCancel = props.role === "empresa" && stream.status === "active" && isChainReady();
  const finalClaim = now >= stream.end;
  // El contrato liquida la cancelación al upper bound de la validez, no al
  // lower: el monto que se muestra usa el mismo instante que exige el script.
  const cancelAvailable = claimableLovelace(stream, now + CANCEL_VALIDITY_WINDOW_MS);
  const cancelPayout = cancelPayoutLovelace(cancelAvailable);
  const cancelExtra = cancelPayout - cancelAvailable;

  const counterpartyLabel = props.role === "empresa" ? t.streamCard.to : t.streamCard.from;
  const counterparty = props.role === "empresa" ? stream.recipient : stream.sender;

  return (
    <article
      className={"neon-frame rounded-2xl p-4 " + (stream.status === "active" ? "" : "neon-frame-2")}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-faint">
            {props.role === "admin" ? t.streamCard.stream : counterpartyLabel}
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-ink">
            {props.role === "admin"
              ? `${stream.recipient.slice(0, 10)}… · ${stream.sender.slice(0, 8)}…`
              : counterparty}
          </p>
          <p className="mt-0.5 truncate text-xs text-faint">UTxO {stream.id.slice(0, 16)}…</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-faint">
            <a
              href={explorerTxUrl(stream.id.split("#")[0])}
              target="_blank"
              rel="noreferrer"
              className="text-accent underline underline-offset-4 transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {t.streamCard.explorer}
            </a>
            {props.updatedAt ? (
              <span>
                ·{" "}
                {t.streamCard.updated(
                  new Date(props.updatedAt).toLocaleTimeString(locale, {
                    hour: "2-digit",
                    minute: "2-digit",
                  }),
                )}
              </span>
            ) : null}
          </p>
        </div>
        <span
          className={
            "shrink-0 rounded-full border px-3 py-1 text-xs " +
            (stream.status === "active"
              ? "border-money/30 bg-money/10 text-money"
              : "border-line bg-surface-2 text-muted")
          }
        >
          {stream.status === "active" ? t.streamCard.active : t.streamCard.cancelled}
        </span>
      </header>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs text-faint">{t.streamCard.available}</p>
          <p className="text-3xl font-semibold tabular-nums text-ink">
            {formatAda(available, locale)}{" "}
            <span className="text-base font-normal text-muted">ADA</span>
          </p>
        </div>
        <p className="text-xs text-muted">
          {t.streamCard.claimedOf(
            formatAda(stream.withdrawn, locale),
            formatAda(stream.total, locale),
          )}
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
          {stream.status === "active"
            ? t.streamCard.endsIn(formatDuration(stream.end - now, locale))
            : t.streamCard.cancelled}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {props.role === "empresa" ? (
            <button
              type="button"
              className={ghostButton + " w-full sm:w-auto"}
              disabled={!canCancel || props.pending}
              onClick={props.onCancel}
            >
              {props.pending ? t.streamCard.cancelling : t.streamCard.cancel}
            </button>
          ) : null}
          {props.role === "trabajador" ? (
            <button
              type="button"
              className={primaryButton + " w-full sm:w-auto"}
              disabled={!canClaim || props.pending}
              onClick={props.onClaim}
            >
              {props.pending
                ? t.streamCard.claiming
                : finalClaim
                  ? t.streamCard.claimFinal(formatAda(available, locale))
                  : t.streamCard.claim(formatAda(available, locale))}
            </button>
          ) : null}
        </div>
      </div>

      {props.pending ? (
        <p
          role="status"
          aria-live="polite"
          className="mt-2 flex items-center gap-2 text-xs text-accent"
        >
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent motion-safe:animate-pulse"
            aria-hidden="true"
          />
          {props.progress ??
            (props.role === "empresa" ? t.streamCard.cancelling : t.streamCard.claiming)}
        </p>
      ) : null}

      {props.role === "empresa" && stream.status === "active" ? (
        <p className="mt-2 text-xs text-faint">{t.streamCard.cancelNote}</p>
      ) : null}

      {props.role === "empresa" && stream.status === "active" && cancelExtra > 0 ? (
        <p className="mt-2 text-xs text-warn text-pretty">
          {t.streamCard.cancelSubsidy(
            formatAda(cancelPayout, locale),
            formatAda(cancelExtra, locale),
          )}
        </p>
      ) : null}

      {props.role === "trabajador" &&
      !finalClaim &&
      available > 0 &&
      available < MIN_PAYOUT_LOVELACE ? (
        <p className="mt-2 text-xs text-faint">
          {t.streamCard.minPayout(
            formatAda(MIN_PAYOUT_LOVELACE, locale),
            formatAda(MIN_PAYOUT_LOVELACE - available, locale),
          )}
        </p>
      ) : null}

      {props.role === "trabajador" &&
      finalClaim &&
      available > 0 &&
      available < MIN_PAYOUT_LOVELACE ? (
        <p className="mt-2 text-xs text-faint text-pretty">
          {t.streamCard.finalTopUp(formatAda(MIN_PAYOUT_LOVELACE - available, locale))}
        </p>
      ) : null}

      {stream.status === "active" && props.paused ? (
        <p className="mt-2 text-xs text-warn text-pretty">{t.streamCard.pausedNote}</p>
      ) : null}
    </article>
  );
}

function EmptyState(props: { role: Role }) {
  const { t } = useI18n();
  const copy =
    props.role === "empresa"
      ? t.emptyState.empresa
      : props.role === "trabajador"
        ? t.emptyState.trabajador
        : t.emptyState.admin;
  return (
    <div className="neon-frame rounded-2xl p-6">
      <p className="text-base font-semibold text-ink">{t.emptyState.title}</p>
      <p className="mt-1 text-sm text-muted text-pretty">{copy}</p>
    </div>
  );
}
