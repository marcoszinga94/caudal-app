import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ProtocolEvent } from "../cardano/activity";

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
}));

vi.mock("../cardano/activity", () => ({
  ACTIVITY_PAGE: 2,
  ACTIVITY_MAX: 4,
  fetchProtocolActivity: mocks.fetch,
}));

import { useProtocolActivity } from "./useProtocolActivity";

const event = (txHash: string): ProtocolEvent => ({
  txHash,
  slot: 1,
  time: 1,
  action: "create",
  sender: "sender",
  recipient: "recipient",
  total: 1,
  start: 0,
  end: 1,
  withdrawn: 0,
  remaining: 1,
  fee: 0,
  seedTx: "seed",
  seedIndex: 0,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetch.mockResolvedValue([event("a"), event("b"), event("c")]);
});

describe("useProtocolActivity", () => {
  it("no consulta la cadena hasta que la solapa está activa", async () => {
    const { result, rerender } = renderHook(
      ({ enabled }) => useProtocolActivity("addr_test1wscript", "nftpolicy", enabled),
      { initialProps: { enabled: false } },
    );
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(result.current.events).toEqual([]);

    rerender({ enabled: true });
    await waitFor(() => expect(result.current.events).toHaveLength(3));
    expect(mocks.fetch).toHaveBeenCalledWith("addr_test1wscript", "nftpolicy", 2);
    expect(result.current.hasMore).toBe(true);
  });

  it("carga más eventos al pedirlo", async () => {
    const { result, rerender } = renderHook(
      ({ enabled }) => useProtocolActivity("addr_test1wscript", "nftpolicy", enabled),
      { initialProps: { enabled: false } },
    );
    rerender({ enabled: true });
    await waitFor(() => expect(result.current.events).toHaveLength(3));

    act(() => result.current.loadMore());
    await waitFor(() =>
      expect(mocks.fetch).toHaveBeenLastCalledWith("addr_test1wscript", "nftpolicy", 4),
    );
    expect(result.current.hasMore).toBe(false);
  });

  it("refresca con el límite actual", async () => {
    const { result, rerender } = renderHook(
      ({ enabled }) => useProtocolActivity("addr_test1wscript", "nftpolicy", enabled),
      { initialProps: { enabled: false } },
    );
    rerender({ enabled: true });
    await waitFor(() => expect(result.current.events).toHaveLength(3));

    act(() => result.current.refresh());
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(2));
    expect(mocks.fetch).toHaveBeenLastCalledWith("addr_test1wscript", "nftpolicy", 2);
  });

  it("traduce el error de la cadena", async () => {
    mocks.fetch.mockRejectedValue(new Error("Network Error"));
    const { result } = renderHook(() =>
      useProtocolActivity("addr_test1wscript", "nftpolicy", true),
    );
    await waitFor(() =>
      expect(result.current.error).toBe(
        "We could not reach the network. Check your connection and try again.",
      ),
    );
    expect(result.current.loading).toBe(false);
  });

  it("no hace nada sin dirección de script", async () => {
    const { result } = renderHook(() => useProtocolActivity(null, null, true));
    await act(async () => {});
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(result.current.events).toEqual([]);
  });
});
