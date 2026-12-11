import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Session } from "../lib/app/session";
import ProtocolSettingsPanel from "./ProtocolSettingsPanel";

const mocks = vi.hoisted(() => ({
  state: {
    configured: true,
    canAdmin: true,
    paused: false as boolean | null,
    pending: null as null | { paused: boolean; applyAfter: number },
    readyToApply: false,
    busy: null as null | "read" | "propose" | "apply",
    error: null as string | null,
    refresh: vi.fn(async () => {}),
    propose: vi.fn(async () => {}),
    apply: vi.fn(async () => {}),
  },
}));

vi.mock("../lib/app/useProtocolSettings", () => ({
  useProtocolSettings: () => mocks.state,
}));
vi.mock("../i18n/context", () => ({
  useI18n: () => ({ locale: "en", t: {} }),
}));

const session: Session = {
  wallet: {} as never,
  address: "addr_test1admin",
  pkh: "admin-pkh",
  roles: ["admin"],
};

const renderPanel = (onRefresh = vi.fn(async () => {})) =>
  render(<ProtocolSettingsPanel session={session} onRefresh={onRefresh} />);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.state.configured = true;
  mocks.state.canAdmin = true;
  mocks.state.paused = false;
  mocks.state.pending = null;
  mocks.state.readyToApply = false;
  mocks.state.busy = null;
  mocks.state.error = null;
});

describe("ProtocolSettingsPanel", () => {
  it("propone pausar o reanudar según el estado", () => {
    const { rerender } = renderPanel();
    fireEvent.click(screen.getByRole("button", { name: /pause/i }));
    expect(mocks.state.propose).toHaveBeenCalledWith(true);

    mocks.state.paused = true;
    rerender(<ProtocolSettingsPanel session={session} onRefresh={vi.fn(async () => {})} />);
    fireEvent.click(screen.getByRole("button", { name: /resume/i }));
    expect(mocks.state.propose).toHaveBeenCalledWith(false);
  });

  it("deshabilita Apply hasta que la cadena lo permite", () => {
    mocks.state.pending = { paused: true, applyAfter: Date.now() + 60_000 };
    mocks.state.readyToApply = false;
    renderPanel();
    expect(screen.getByRole("button", { name: /apply/i })).toBeDisabled();
  });

  it("aplica la propuesta y refresca cuando está lista", async () => {
    mocks.state.pending = { paused: true, applyAfter: Date.now() - 1_000 };
    mocks.state.readyToApply = true;
    const onRefresh = vi.fn(async () => {});
    renderPanel(onRefresh);
    fireEvent.click(screen.getByRole("button", { name: /apply/i }));
    await waitFor(() => expect(mocks.state.apply).toHaveBeenCalled());
    await waitFor(() => expect(onRefresh).toHaveBeenCalled());
  });

  it("muestra avisos de configuración y permisos", () => {
    mocks.state.configured = false;
    const { rerender } = renderPanel();
    expect(screen.getByText(/PUBLIC_SETTINGS_SEED/)).toBeInTheDocument();

    mocks.state.configured = true;
    mocks.state.canAdmin = false;
    rerender(<ProtocolSettingsPanel session={session} onRefresh={vi.fn(async () => {})} />);
    expect(screen.getByText(/not the Settings key/i)).toBeInTheDocument();
  });

  it("muestra el error", () => {
    mocks.state.error = "boom";
    renderPanel();
    expect(screen.getByRole("alert")).toHaveTextContent("boom");
  });
});
