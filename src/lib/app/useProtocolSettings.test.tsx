import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Session } from "./session";
import { useProtocolSettings } from "./useProtocolSettings";

const mocks = vi.hoisted(() => ({
  deployment: {
    seedUtxo: { txHash: "aa".repeat(32), outputIndex: 0 },
    authKeyHash: "admin-pkh",
    applyDelay: 0,
  } as null | {
    seedUtxo: { txHash: string; outputIndex: number };
    authKeyHash: string;
    applyDelay: number;
  },
  read: vi.fn(),
  proposePaused: vi.fn(),
  apply: vi.fn(),
  chainNow: vi.fn(),
  clearProviderCache: vi.fn(),
  friendlyError: vi.fn((error: unknown) => String(error)),
}));

vi.mock("../cardano/config", () => ({
  settingsDeployment: () => mocks.deployment,
}));
vi.mock("../cardano/chain", () => ({
  clearProviderCache: mocks.clearProviderCache,
}));
vi.mock("../cardano/settings", () => ({
  ProtocolSettings: class {
    read = mocks.read;
    proposePaused = mocks.proposePaused;
    apply = mocks.apply;
    chainNow = mocks.chainNow;
  },
}));
vi.mock("./errors", () => ({
  friendlyError: mocks.friendlyError,
}));

const session: Session = {
  wallet: {} as never,
  address: "addr_test1admin",
  pkh: "admin-pkh",
  roles: ["admin"],
};

const built = () => ({ sign: vi.fn(async () => {}), submit: vi.fn(async () => {}) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.deployment = {
    seedUtxo: { txHash: "aa".repeat(32), outputIndex: 0 },
    authKeyHash: "admin-pkh",
    applyDelay: 0,
  };
  mocks.read.mockResolvedValue({ paused: false, pending: null });
  mocks.proposePaused.mockResolvedValue({ built: built(), applyAfter: 1_000 });
  mocks.apply.mockResolvedValue(built());
  mocks.chainNow.mockResolvedValue(0);
  mocks.friendlyError.mockImplementation((error: unknown) => String(error));
});

describe("useProtocolSettings", () => {
  it("lee el estado y detecta admin", async () => {
    const { result } = renderHook(() => useProtocolSettings(session, "en", true));
    await waitFor(() => expect(result.current.paused).toBe(false));
    expect(result.current.configured).toBe(true);
    expect(result.current.canAdmin).toBe(true);
    expect(mocks.read).toHaveBeenCalled();
  });

  it("no lee si está deshabilitado o no hay deployment", async () => {
    const disabled = renderHook(() => useProtocolSettings(session, "en", false));
    expect(disabled.result.current.configured).toBe(true);
    expect(mocks.read).not.toHaveBeenCalled();

    mocks.deployment = null;
    const missing = renderHook(() => useProtocolSettings(session, "en", true));
    expect(missing.result.current.configured).toBe(false);
    expect(missing.result.current.canAdmin).toBe(false);
  });

  it("marca no-admin si el pkh no es la clave de Settings", () => {
    const { result } = renderHook(() =>
      useProtocolSettings({ ...session, pkh: "otro" }, "en", true),
    );
    expect(result.current.canAdmin).toBe(false);
  });

  it("propone y deja el pending con applyAfter", async () => {
    const { result } = renderHook(() => useProtocolSettings(session, "en", true));
    await waitFor(() => expect(result.current.paused).toBe(false));

    await act(async () => {
      await result.current.propose(true);
    });

    expect(mocks.proposePaused).toHaveBeenCalledWith(true);
    expect(result.current.pending).toEqual({ paused: true, applyAfter: 1_000 });
    expect(mocks.clearProviderCache).toHaveBeenCalled();
    await waitFor(() => expect(mocks.chainNow).toHaveBeenCalled());
    expect(result.current.readyToApply).toBe(false);
  });

  it("habilita apply cuando el tip de la cadena ya alcanzó applyAfter", async () => {
    mocks.read.mockResolvedValue({
      paused: false,
      pending: { paused: true, applyAfter: 5_000 },
    });
    mocks.chainNow.mockResolvedValue(5_000);

    const { result } = renderHook(() => useProtocolSettings(session, "en", true));

    await waitFor(() => expect(result.current.readyToApply).toBe(true));
  });

  it("no habilita apply si el tip todavía no llegó a applyAfter", async () => {
    mocks.read.mockResolvedValue({
      paused: false,
      pending: { paused: true, applyAfter: 5_000 },
    });
    mocks.chainNow.mockResolvedValue(4_999);

    const { result } = renderHook(() => useProtocolSettings(session, "en", true));

    await waitFor(() => expect(mocks.chainNow).toHaveBeenCalled());
    expect(result.current.readyToApply).toBe(false);
  });

  it("aplica la propuesta y refresca", async () => {
    mocks.read.mockResolvedValue({ paused: true, pending: null });
    const { result } = renderHook(() => useProtocolSettings(session, "en", true));
    await waitFor(() => expect(result.current.paused).toBe(true));

    await act(async () => {
      await result.current.apply();
    });

    expect(mocks.apply).toHaveBeenCalled();
    expect(result.current.paused).toBe(true);
    expect(result.current.pending).toBeNull();
  });

  it("muestra el error traducido", async () => {
    mocks.read.mockRejectedValue(new Error("boom"));
    mocks.friendlyError.mockReturnValue("boom traducido");
    const { result } = renderHook(() => useProtocolSettings(session, "en", true));
    await waitFor(() => expect(result.current.error).toBe("boom traducido"));
    expect(result.current.busy).toBeNull();
  });
});
