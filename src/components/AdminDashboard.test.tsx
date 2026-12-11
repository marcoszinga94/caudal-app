import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { COMPANY_PKH, WORKER_PKH, makeViewStream } from "../test/fixtures";
import { shortPkh } from "../lib/app/admin";
import AdminDashboard from "./AdminDashboard";
import { I18nProvider } from "../i18n/context";
import type { ReactElement } from "react";

const renderAdmin = (ui: ReactElement) => render(<I18nProvider locale="es">{ui}</I18nProvider>);

const OTHER_COMPANY = "cc".repeat(28);
const OTHER_WORKER = "dd".repeat(28);

const mocks = vi.hoisted(() => ({
  activity: {
    events: [] as Array<Record<string, unknown>>,
    loading: false,
    error: null as string | null,
    hasMore: false,
    loadMore: vi.fn(),
    refresh: vi.fn(),
  },
}));

vi.mock("../lib/app/useProtocolActivity", () => ({
  useProtocolActivity: () => mocks.activity,
}));

const streams = [
  makeViewStream({
    id: "a",
    sender: COMPANY_PKH,
    recipient: WORKER_PKH,
    total: 600_000_000,
    withdrawn: 100_000_000,
  }),
  makeViewStream({
    id: "b",
    sender: COMPANY_PKH,
    recipient: OTHER_WORKER,
    total: 300_000_000,
    withdrawn: 50_000_000,
  }),
  makeViewStream({
    id: "c",
    sender: OTHER_COMPANY,
    recipient: WORKER_PKH,
    total: 150_000_000,
    withdrawn: 0,
  }),
];

const event = (overrides: Record<string, unknown> = {}) => ({
  txHash: "aa".repeat(32),
  slot: 1,
  time: Date.now(),
  action: "create",
  sender: COMPANY_PKH,
  recipient: WORKER_PKH,
  total: 600_000_000,
  withdrawn: 0,
  remaining: 600_000_000,
  fee: 4_500_000,
  ...overrides,
});

beforeEach(() => {
  window.localStorage.clear();
  mocks.activity.events = [];
  mocks.activity.loading = false;
  mocks.activity.error = null;
  mocks.activity.hasMore = false;
  mocks.activity.loadMore.mockReset();
  mocks.activity.refresh.mockReset();
});

describe("AdminDashboard", () => {
  it("muestra el resumen y las empresas", () => {
    renderAdmin(
      <AdminDashboard
        streams={streams}
        scriptAddress="addr_test1wscript"
        paused={false}
        onRefresh={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "Administración" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Empresas \(2\)/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Trabajadores \(2\)/ })).toBeInTheDocument();
    expect(screen.getByText("Comisión de creación")).toBeInTheDocument();
    expect(screen.getAllByText(shortPkh(COMPANY_PKH)).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Ver trabajadores (2)" })).toBeInTheDocument();
  });

  it("despliega los trabajadores de una empresa", async () => {
    const user = userEvent.setup();
    renderAdmin(
      <AdminDashboard
        streams={streams}
        scriptAddress="addr_test1wscript"
        paused={false}
        onRefresh={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Ver trabajadores (2)" }));
    expect(screen.getByRole("button", { name: "Ocultar trabajadores" })).toBeInTheDocument();
    expect(screen.getAllByText(shortPkh(OTHER_WORKER)).length).toBeGreaterThan(0);
    expect(screen.getByRole("columnheader", { name: "Trabajador" })).toBeInTheDocument();
  });

  it("lista los trabajadores por empresa en su solapa", async () => {
    const user = userEvent.setup();
    renderAdmin(
      <AdminDashboard
        streams={streams}
        scriptAddress="addr_test1wscript"
        paused={false}
        onRefresh={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("tab", { name: /Trabajadores \(2\)/ }));
    const panel = screen.getByRole("tabpanel", { name: "Trabajadores por empresa" });
    expect(within(panel).getAllByText(shortPkh(WORKER_PKH)).length).toBeGreaterThan(0);
    expect(within(panel).getAllByText(shortPkh(OTHER_COMPANY)).length).toBeGreaterThan(0);
    expect(within(panel).getAllByRole("table").length).toBe(2);
  });

  it("muestra la actividad on-chain y carga más", async () => {
    const user = userEvent.setup();
    mocks.activity.events = [
      event(),
      event({
        txHash: "bb".repeat(32),
        action: "claim",
        withdrawn: 300_000_000,
        remaining: 300_000_000,
      }),
      event({
        txHash: "cc".repeat(32),
        action: "cancel",
        sender: "",
        recipient: "",
        total: 0,
        remaining: 0,
        fee: 0,
      }),
    ];
    mocks.activity.hasMore = true;

    renderAdmin(
      <AdminDashboard
        streams={streams}
        scriptAddress="addr_test1wscript"
        paused={false}
        onRefresh={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("tab", { name: "Actividad" }));
    expect(screen.getByText("Apertura")).toBeInTheDocument();
    expect(screen.getByText("Cobro")).toBeInTheDocument();
    expect(screen.getByText("Cierre")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: `Ver transacción ${"aa".repeat(32)} en Cardanoscan` }),
    ).toHaveAttribute("href", `https://preprod.cardanoscan.io/transaction/${"aa".repeat(32)}`);

    await user.click(screen.getByRole("button", { name: "Cargar más" }));
    expect(mocks.activity.loadMore).toHaveBeenCalledTimes(1);
  });

  it("muestra el error de actividad", async () => {
    const user = userEvent.setup();
    mocks.activity.error = "La red no respondió.";

    renderAdmin(
      <AdminDashboard
        streams={streams}
        scriptAddress="addr_test1wscript"
        paused={false}
        onRefresh={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("tab", { name: "Actividad" }));
    expect(screen.getByRole("alert")).toHaveTextContent("La red no respondió.");
  });

  it("guarda un alias local para una empresa", async () => {
    const user = userEvent.setup();
    renderAdmin(
      <AdminDashboard
        streams={streams}
        scriptAddress="addr_test1wscript"
        paused={false}
        onRefresh={vi.fn()}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: `Editar alias de ${shortPkh(COMPANY_PKH)}` }),
    );
    await user.type(
      screen.getByRole("textbox", { name: `Alias para ${shortPkh(COMPANY_PKH)}` }),
      "Acme",
    );
    await user.click(screen.getByRole("button", { name: "Guardar alias" }));

    expect(screen.getByText("Acme")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Alias guardado en este navegador.");
    expect(JSON.parse(window.localStorage.getItem("caudal:aliases") ?? "{}")).toEqual({
      [COMPANY_PKH]: "Acme",
    });
  });

  it("avisa si el protocolo está pausado y refresca", async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn(async () => {});
    renderAdmin(
      <AdminDashboard
        streams={streams}
        scriptAddress="addr_test1wscript"
        paused
        onRefresh={onRefresh}
      />,
    );

    expect(screen.getByText(/El protocolo está pausado/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Actualizar" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("avisa si no puede copiar la dirección del script", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      configurable: true,
    });

    renderAdmin(
      <AdminDashboard
        streams={streams}
        scriptAddress="addr_test1wscript"
        paused={false}
        onRefresh={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Copiar dirección del script" }));
    expect(await screen.findByText("No se pudo copiar")).toBeInTheDocument();
  });

  it("muestra el estado vacío sin empresas", () => {
    renderAdmin(
      <AdminDashboard streams={[]} scriptAddress={null} paused={null} onRefresh={vi.fn()} />,
    );

    expect(screen.getByText("No hay empresas con streams en el script.")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Empresas \(0\)/ })).toBeInTheDocument();
  });
});
