import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Constantes locales: importar `test/fixtures` evalúa `castProtocol` de Mesh,
// que acá está mockeado.
const COMPANY_PKH = "e10a23591a95bee3ea700239e23d9e8a1280ed46da9b81b78ed1f045";
const WORKER_PKH = "03328a4bed726fe5a4152a4a8d639ad4420327dfaa1af13954b4fac7";
const COMPANY_ADDRESS =
  "addr_test1qrss5g6er22macl2wqprnc3an69p9q8dgmdfhqdh3mglq3ggkrmsdcehk5py79tm48hm3ggjw97nj76y9yerr6lyf0nsmvzwq5";
const WORKER_ADDRESS =
  "addr_test1qqpn9zjta4exledyz54y4rtrnt2yyqe8m74p4ufe2j6043mjh3tz4ce7rtlw5chykgt4h6qpw4llmvk44nsxq6uq87uq5ysw33";

const DAY_MS = 86_400_000;

const makeViewStream = (overrides: Record<string, unknown> = {}) => ({
  id: "6ba046d57a40ff0ed984bc522292dcfc70ff2322e42e3ee795c9f11f4487c6e7",
  sender: COMPANY_PKH,
  recipient: WORKER_PKH,
  total: 100_000_000,
  start: Date.now() - DAY_MS / 2,
  end: Date.now() + DAY_MS / 2,
  withdrawn: 0,
  status: "active" as const,
  ...overrides,
});

const mocks = vi.hoisted(() => ({
  store: {
    streams: [] as unknown[],
    loading: false,
    loaded: true,
    pending: null as string | null,
    pendingCreate: null as null | {
      recipient: string;
      total: number;
      start: number;
      end: number;
      phase: "signing" | "submitting" | "indexing";
    },
    error: null as string | null,
    errorDetail: null as string | null,
    progress: null as string | null,
    paused: false,
    updatedAt: null as number | null,
    scriptAddress: "addr_test1wscript",
    nftPolicyId: "policytest",
    missing: [] as string[],
    refresh: vi.fn(),
    create: vi.fn(),
    claim: vi.fn(),
    cancel: vi.fn(),
  },
  session: null as unknown,
  accounts: [] as Array<{ id: string; label: string; words: string }>,
  connectWallet: vi.fn(),
  connectLocalAccount: vi.fn(),
  listLocalAccounts: vi.fn(),
  saveLocalAccount: vi.fn(),
  updateLocalAccount: vi.fn(),
  removeLocalAccount: vi.fn(),
  cloud: {
    configured: false,
    status: "disabled" as string,
    email: null as string | null,
    accounts: [] as Array<{ id: string; label: string; words: string }>,
    busy: false,
    error: null as string | null,
    recovery: false,
    sendLink: vi.fn(),
    signIn: vi.fn(),
    signUp: vi.fn(),
    resetPassword: vi.fn(),
    updatePassword: vi.fn(),
    signOut: vi.fn(),
    lock: vi.fn(),
    unlock: vi.fn(),
    add: vi.fn(),
    edit: vi.fn(),
    remove: vi.fn(),
    importLocal: vi.fn(),
  },
}));

vi.mock("../lib/app/useStreams", () => ({
  useStreams: () => mocks.store,
  streamTotals: () => ({ active: 1, available: 50_000_000, fee: 0 }),
}));

vi.mock("../lib/app/session", () => ({
  listWallets: () => [{ name: "lace" }],
  connectWallet: mocks.connectWallet,
  connectLocalAccount: mocks.connectLocalAccount,
  rolesFor: (session: { roles: string[] }) => session.roles,
  shortAddress: (address: string) => `${address.slice(0, 10)}…`,
  listLocalAccounts: mocks.listLocalAccounts,
  saveLocalAccount: mocks.saveLocalAccount,
  updateLocalAccount: mocks.updateLocalAccount,
  removeLocalAccount: mocks.removeLocalAccount,
  preferredRole: (pkh: string) => {
    const value = window.localStorage.getItem(`caudal:role:${pkh}`);
    return value === "empresa" || value === "trabajador" ? value : null;
  },
  rememberRole: (pkh: string, role: string) => {
    if (role !== "admin") window.localStorage.setItem(`caudal:role:${pkh}`, role);
  },
}));

vi.mock("../lib/app/useProtocolActivity", () => ({
  useProtocolActivity: () => ({
    events: [],
    loading: false,
    error: null,
    hasMore: false,
    loadMore: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("../lib/app/cloud", () => ({
  useCloudVault: () => mocks.cloud,
  isCloudConfigured: false,
  MIN_PASSPHRASE: 12,
  MIN_ACCOUNT_PASSWORD: 6,
  cloudAliasStatus: async () => "disabled",
  listCloudAliases: async () => ({}),
  saveCloudAlias: async () => true,
}));

vi.mock("@meshsdk/core", () => ({
  deserializeAddress: () => ({ pubKeyHash: "a".repeat(56) }),
  SLOT_CONFIG_NETWORK: {
    preprod: { zeroTime: 0, zeroSlot: 0, slotLength: 1000 },
    mainnet: { zeroTime: 0, zeroSlot: 0, slotLength: 1000 },
  },
  CachedFetcher: { wrap: () => ({ clear: () => {} }) },
  KoiosProvider: class {},
  deserializeDatum: () => ({}),
  stringToHex: (value: string) => value,
  mConStr0: () => ({}),
  mConStr1: () => ({}),
  resolveDataHash: () => "",
  resolveScriptHash: () => "",
  applyParamsToScript: () => "",
  serializePlutusScript: () => ({ address: "" }),
  serializeData: () => "",
  certificate: {},
  guard: {},
  withdrawal: {},
  mint: {},
  output: {},
  spend: {},
  validity: {},
  TxBuilder: class {},
}));

import AppShell from "./AppShell";
import { I18nProvider } from "../i18n/context";

const sessionFor = (pkh: string, address: string, roles: string[]) => ({
  wallet: {},
  address,
  pkh,
  roles,
});

const renderApp = () =>
  render(
    <I18nProvider locale="es">
      <AppShell locale="es" alternateHref="/app" />
    </I18nProvider>,
  );

const now = Date.now();

beforeEach(() => {
  mocks.store.streams = [];
  mocks.store.pending = null;
  mocks.store.pendingCreate = null;
  mocks.store.error = null;
  mocks.store.errorDetail = null;
  mocks.store.progress = null;
  mocks.store.paused = false;
  mocks.store.updatedAt = null;
  mocks.session = null;
  mocks.accounts = [];
  mocks.cloud.configured = false;
  mocks.cloud.status = "disabled";
  mocks.cloud.email = null;
  mocks.cloud.accounts = [];
  mocks.cloud.busy = false;
  mocks.cloud.error = null;
  mocks.cloud.recovery = false;
  mocks.cloud.updatePassword.mockReset();
  mocks.connectWallet.mockReset();
  mocks.connectLocalAccount.mockReset();
  mocks.listLocalAccounts.mockReturnValue([]);
  mocks.saveLocalAccount.mockImplementation((label: string, words: string) => {
    const account = { id: "a1", label, words };
    mocks.accounts = [account];
    return mocks.accounts;
  });
  mocks.updateLocalAccount.mockImplementation((id: string, label: string, words: string) => {
    mocks.accounts = [{ id, label, words }];
    return mocks.accounts;
  });
  mocks.removeLocalAccount.mockReturnValue([]);
  mocks.store.create.mockReset();
  mocks.store.claim.mockReset();
  mocks.store.cancel.mockReset();
  // Los tests que no prueban el onboarding arrancan con un uso ya elegido.
  window.localStorage.setItem(`caudal:role:${COMPANY_PKH}`, "empresa");
  window.localStorage.setItem(`caudal:role:${WORKER_PKH}`, "trabajador");
});

describe("AppShell", () => {
  it("muestra el login con la wallet instalada", () => {
    renderApp();
    expect(screen.getByText("Ingrese con su wallet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /lace/i })).toBeInTheDocument();
    expect(screen.queryByText("Cuentas en la nube")).not.toBeInTheDocument();
  });

  it("permite agregar y listar una cuenta de prueba", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "Agregar" }));
    await user.type(screen.getByPlaceholderText("Admin, Empresa, Trabajador"), "Admin test");
    await user.type(
      screen.getByPlaceholderText("doce o veinticuatro palabras separadas por espacios"),
      "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    );
    await user.click(screen.getByRole("checkbox", { name: /cuenta de prueba/i }));
    await user.click(screen.getByRole("button", { name: "Agregar cuenta" }));

    expect(screen.getByText("Admin test")).toBeInTheDocument();
    expect(mocks.saveLocalAccount).toHaveBeenCalledWith(
      "Admin test",
      "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    );
  });

  it("exige confirmar que la cuenta es de prueba antes de guardar", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: "Agregar" }));
    await user.type(screen.getByPlaceholderText("Admin, Empresa, Trabajador"), "Admin test");
    await user.type(
      screen.getByPlaceholderText("doce o veinticuatro palabras separadas por espacios"),
      "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    );

    const submit = screen.getByRole("button", { name: "Agregar cuenta" });
    expect(submit).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: /cuenta de prueba/i }));
    expect(submit).toBeEnabled();
  });

  it("enlaza a la página para definir la contraseña", () => {
    mocks.cloud.configured = true;
    mocks.cloud.status = "locked";
    mocks.cloud.email = "vos@ejemplo.com";

    renderApp();

    expect(screen.getByRole("link", { name: "Definir contraseña" })).toHaveAttribute(
      "href",
      "/es/change-password",
    );
  });

  it("permite mostrar y ocultar la contraseña", async () => {
    const user = userEvent.setup();
    mocks.cloud.configured = true;
    mocks.cloud.status = "locked";
    mocks.cloud.email = "vos@ejemplo.com";

    renderApp();

    const input = screen.getByLabelText("Contraseña del vault");
    expect(input).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Mostrar contraseña" }));
    expect(input).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Ocultar contraseña" }));
    expect(input).toHaveAttribute("type", "password");
  });

  it("como trabajador muestra el cobro y llama a claim", async () => {
    const user = userEvent.setup();
    mocks.session = sessionFor(WORKER_PKH, WORKER_ADDRESS, ["trabajador"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);
    mocks.store.streams = [makeViewStream({ start: now - 43_200_000, end: now + 43_200_000 })];

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));

    await waitFor(() => expect(screen.getByText("Disponible ahora")).toBeInTheDocument());
    const claim = await screen.findByRole("button", { name: /Cobrar/ });
    await user.click(claim);
    expect(mocks.store.claim).toHaveBeenCalledTimes(1);
  });

  it("permite cobrar aunque el protocolo esté pausado", async () => {
    const user = userEvent.setup();
    mocks.session = sessionFor(WORKER_PKH, WORKER_ADDRESS, ["trabajador"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);
    mocks.store.paused = true;
    mocks.store.streams = [makeViewStream({ start: now - 43_200_000, end: now + 43_200_000 })];

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));

    const claim = await screen.findByRole("button", { name: /Cobrar .*ADA/ });
    expect(claim).toBeEnabled();
    expect(
      screen.getByText(
        "Protocolo pausado: no se abren streams nuevas, pero los cobros siguen funcionando.",
      ),
    ).toBeInTheDocument();
  });

  it("muestra Cobrar y cerrar cuando la stream terminó", async () => {
    const user = userEvent.setup();
    mocks.session = sessionFor(WORKER_PKH, WORKER_ADDRESS, ["trabajador"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);
    mocks.store.streams = [makeViewStream({ start: now - 86_400_000, end: now - 1_000 })];

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));

    expect(await screen.findByRole("button", { name: /Cobrar y cerrar/ })).toBeInTheDocument();
  });

  it("deshabilita la apertura cuando el protocolo está pausado", async () => {
    const user = userEvent.setup();
    mocks.session = sessionFor(COMPANY_PKH, COMPANY_ADDRESS, ["empresa"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);
    mocks.store.paused = true;

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));

    expect(await screen.findByRole("button", { name: "Abrir stream" })).toBeDisabled();
    expect(
      screen.getByText(
        "El protocolo está pausado: no se pueden abrir streams nuevas. Los cobros siguen funcionando.",
      ),
    ).toBeInTheDocument();
  });

  it("rechaza un monto mayor al máximo", async () => {
    const user = userEvent.setup();
    mocks.session = sessionFor(COMPANY_PKH, COMPANY_ADDRESS, ["empresa"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));
    await screen.findByRole("heading", { name: "Abrir un stream" });

    await user.type(screen.getByPlaceholderText("addr_test1…"), WORKER_ADDRESS);
    const amount = screen.getByLabelText("Monto total (ADA)");
    await user.clear(amount);
    await user.type(amount, "2000000000");
    await user.click(screen.getByRole("button", { name: "Abrir stream" }));

    expect(await screen.findByText(/El monto máximo es/)).toBeInTheDocument();
    expect(mocks.store.create).not.toHaveBeenCalled();
  });

  it("como empresa permite cancelar el stream", async () => {
    const user = userEvent.setup();
    mocks.session = sessionFor(COMPANY_PKH, COMPANY_ADDRESS, ["empresa"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);
    mocks.store.streams = [
      makeViewStream({ sender: COMPANY_PKH, start: now - 43_200_000, end: now + 43_200_000 }),
    ];

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));

    const cancel = await screen.findByRole("button", { name: "Cancelar" });
    await user.click(cancel);
    expect(mocks.store.cancel).toHaveBeenCalledTimes(1);
  });

  it("muestra el preview del stream mientras se genera", async () => {
    const user = userEvent.setup();
    mocks.session = sessionFor(COMPANY_PKH, COMPANY_ADDRESS, ["empresa"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);
    mocks.store.pendingCreate = {
      recipient: WORKER_PKH,
      total: 100_000_000,
      start: now,
      end: now + 86_400_000,
      phase: "indexing",
    };

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));

    const preview = await screen.findByTestId("pending-stream");
    expect(preview).toHaveTextContent("Generando contrato");
    expect(preview).toHaveTextContent("Confirmando en la cadena");
    expect(preview).toHaveTextContent("100");
  });

  it("muestra el progreso de cancelación en la tarjeta del stream", async () => {
    const user = userEvent.setup();
    mocks.session = sessionFor(COMPANY_PKH, COMPANY_ADDRESS, ["empresa"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);
    const stream = makeViewStream();
    mocks.store.streams = [stream];
    mocks.store.pending = stream.id;
    mocks.store.progress = "Confirmando la cancelación en la cadena…";

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));

    expect(
      (await screen.findAllByText("Confirmando la cancelación en la cadena…")).length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Cancelando…" })).toBeDisabled();
  });

  it("guarda un contacto y lo usa para completar el destinatario", async () => {
    const user = userEvent.setup();
    mocks.session = sessionFor(COMPANY_PKH, COMPANY_ADDRESS, ["empresa"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));
    await screen.findByRole("heading", { name: "Abrir un stream" });

    await user.click(screen.getByRole("button", { name: "Agregar contacto" }));
    await user.type(screen.getByLabelText("Nombre"), "Ana");
    await user.type(screen.getByLabelText("Apellido"), "Pérez");
    await user.type(screen.getByLabelText("Cuenta"), "Nómina");
    await user.type(screen.getByLabelText("Dirección de la cuenta"), WORKER_ADDRESS);
    await user.click(screen.getByRole("button", { name: "Guardar contacto" }));

    expect(await screen.findByText("Ana Pérez")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Contacto guardado.");

    await user.selectOptions(
      screen.getByRole("combobox"),
      screen.getByRole("option", { name: "Ana Pérez · Nómina" }),
    );
    expect(screen.getByPlaceholderText("addr_test1…")).toHaveValue(WORKER_ADDRESS);
  });

  it("pregunta el uso la primera vez y muestra solo el panel elegido", async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem(`caudal:role:${COMPANY_PKH}`);
    mocks.session = sessionFor(COMPANY_PKH, COMPANY_ADDRESS, ["empresa"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));

    expect(
      await screen.findByRole("heading", { name: "¿Para qué vas a usar esta cuenta?" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Abrir un stream" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Para cobrar/ }));

    expect(await screen.findByRole("heading", { name: "Su cobro" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Abrir un stream" })).not.toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Roles" })).toHaveTextContent("Trabajador");
    expect(screen.getByRole("navigation", { name: "Roles" })).not.toHaveTextContent("Empresa");
    expect(window.localStorage.getItem(`caudal:role:${COMPANY_PKH}`)).toBe("trabajador");
  });

  it("permite cambiar el uso y oculta el panel anterior", async () => {
    const user = userEvent.setup();
    mocks.session = sessionFor(COMPANY_PKH, COMPANY_ADDRESS, ["empresa"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));
    await screen.findByRole("heading", { name: "Abrir un stream" });

    await user.click(screen.getByRole("button", { name: "Cambiar uso" }));
    await user.click(screen.getByRole("button", { name: /Para cobrar/ }));

    expect(await screen.findByRole("heading", { name: "Su cobro" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Abrir un stream" })).not.toBeInTheDocument();
    expect(window.localStorage.getItem(`caudal:role:${COMPANY_PKH}`)).toBe("trabajador");
  });

  it("como admin muestra solo el dashboard y no el panel de empresa", async () => {
    const user = userEvent.setup();
    mocks.session = sessionFor(COMPANY_PKH, COMPANY_ADDRESS, ["admin"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);
    mocks.store.streams = [
      makeViewStream({ sender: COMPANY_PKH, start: now - 43_200_000, end: now + 43_200_000 }),
    ];

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Administración" })).toBeInTheDocument(),
    );
    expect(screen.queryByText("Disponible ahora")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Abrir stream" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Panel del protocolo" })).not.toBeInTheDocument();
  });

  it("muestra error, detalle técnico y progreso", async () => {
    const user = userEvent.setup();
    mocks.session = sessionFor(COMPANY_PKH, COMPANY_ADDRESS, ["empresa"]);
    mocks.connectWallet.mockResolvedValue(mocks.session);
    mocks.store.error = "La red no aceptó la transacción.";
    mocks.store.errorDetail = "TxBuildError: boom";
    mocks.store.progress = "Preparando tu wallet para recibir el contrato…";

    renderApp();
    await user.click(screen.getByRole("button", { name: /lace/i }));

    await waitFor(() => {
      expect(screen.getByText("La red no aceptó la transacción.")).toBeInTheDocument();
      expect(screen.getByText("Detalle técnico")).toBeInTheDocument();
      expect(
        screen.getByText("Preparando tu wallet para recibir el contrato…"),
      ).toBeInTheDocument();
    });
  });
});
