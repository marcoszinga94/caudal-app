import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Session } from "./session";
import type { ViewStream } from "./model";
import { useStreams } from "./useStreams";

const COMPANY_PKH = "e10a23591a95bee3ea700239e23d9e8a1280ed46da9b81b78ed1f045";
const WORKER_PKH = "03328a4bed726fe5a4152a4a8d639ad4420327dfaa1af13954b4fac7";
const WORKER_ADDRESS =
  "addr_test1qqpn9zjta4exledyz54y4rtrnt2yyqe8m74p4ufe2j6043mjh3tz4ce7rtlw5chykgt4h6qpw4llmvk44nsxq6uq87uq5ysw33";
const SCRIPT_ADDRESS = "addr_test1wq7gy9ncr58xtpqnu3mt92u0ywfw09c8ke9fjtwqp9j4dhqdn6ays";
const DAY_MS = 86_400_000;

const mocks = vi.hoisted(() => ({
  fetchStreams: vi.fn(),
  fetchPaused: vi.fn(),
  clearProviderCache: vi.fn(),
  streamScript: vi.fn(() => ({
    address: "addr_test1wscript",
    hash: "hash",
    code: "code",
    nftPolicyId: "policytest",
    nftCode: "nftcode",
  })),
  createStreamTx: vi.fn(),
  claimStreamTx: vi.fn(),
  cancelStreamTx: vi.fn(),
  recipientPaymentAddress: vi.fn(),
  rememberRecipientAddress: vi.fn(),
}));

vi.mock("../cardano/chain", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../cardano/chain")>()),
  fetchStreams: mocks.fetchStreams,
  fetchPaused: mocks.fetchPaused,
  clearProviderCache: mocks.clearProviderCache,
}));

vi.mock("../cardano/scripts", () => ({
  streamScript: mocks.streamScript,
}));

vi.mock("../cardano/tx", () => ({
  createStreamTx: mocks.createStreamTx,
  claimStreamTx: mocks.claimStreamTx,
  cancelStreamTx: mocks.cancelStreamTx,
}));

vi.mock("./recipients", () => ({
  recipientPaymentAddress: mocks.recipientPaymentAddress,
  rememberRecipientAddress: mocks.rememberRecipientAddress,
}));

const session: Session = {
  wallet: {} as never,
  address: WORKER_ADDRESS,
  pkh: WORKER_PKH,
  roles: ["empresa"],
};

const now = Date.now();

const chainStream = (overrides: Record<string, unknown> = {}) => ({
  utxo: {
    input: { txHash: "aa".repeat(32), outputIndex: 0 },
    output: {
      address: SCRIPT_ADDRESS,
      amount: [{ unit: "lovelace", quantity: "100000000" }],
      plutusData: "d87980",
    },
  },
  sender: COMPANY_PKH,
  recipient: WORKER_PKH,
  total: 100_000_000,
  start: now - DAY_MS / 2,
  end: now + DAY_MS / 2,
  withdrawn: 0,
  ...overrides,
});

const built = () => ({ sign: vi.fn(async () => {}), submit: vi.fn(async () => {}) });

const viewStream = (overrides: Partial<ViewStream> = {}): ViewStream => ({
  id: `${"aa".repeat(32)}#0`,
  sender: COMPANY_PKH,
  recipient: WORKER_PKH,
  total: 100_000_000,
  start: now - DAY_MS / 2,
  end: now + DAY_MS / 2,
  withdrawn: 0,
  status: "active",
  utxo: chainStream().utxo as never,
  ...overrides,
  seedTx: overrides.seedTx ?? "cd".repeat(32),
  seedIndex: overrides.seedIndex ?? 0,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetchStreams.mockResolvedValue([chainStream()]);
  mocks.fetchPaused.mockResolvedValue(false);
  mocks.streamScript.mockReturnValue({
    address: "addr_test1wscript",
    hash: "hash",
    code: "code",
    nftPolicyId: "policytest",
    nftCode: "nftcode",
  });
  mocks.recipientPaymentAddress.mockResolvedValue(WORKER_ADDRESS);
});

describe("useStreams", () => {
  it("no hace nada sin sesión", async () => {
    const { result } = renderHook(() => useStreams(null));
    await act(async () => {
      await result.current.refresh();
      await result.current.create({ recipientAddress: WORKER_ADDRESS, totalLovelace: 1, days: 1 });
    });
    expect(mocks.fetchStreams).not.toHaveBeenCalled();
    expect(result.current.streams).toEqual([]);
    expect(result.current.loaded).toBe(false);
  });

  it("carga los streams y el estado de pausa al conectar", async () => {
    const { result } = renderHook(() => useStreams(session));

    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(mocks.fetchStreams).toHaveBeenCalledWith("addr_test1wscript", "policytest");
    expect(mocks.fetchPaused).toHaveBeenCalled();
    expect(result.current.streams).toHaveLength(1);
    expect(result.current.streams[0].id).toBe(`${"aa".repeat(32)}#0`);
    expect(result.current.paused).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("traduce un error de la cadena y guarda el detalle técnico", async () => {
    mocks.fetchStreams.mockRejectedValueOnce(new TypeError("Network Error"));
    const { result } = renderHook(() => useStreams(session));

    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.error).toBe(
      "We could not reach the network. Check your connection and try again.",
    );
    expect(result.current.errorDetail).toContain("TypeError: Network Error");
  });

  it("crea un stream, firma, envía y refresca", async () => {
    const tx = built();
    mocks.createStreamTx.mockResolvedValue(tx);
    const { result } = renderHook(() => useStreams(session));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      await result.current.create({
        recipientAddress: WORKER_ADDRESS,
        totalLovelace: 100_000_000,
        days: 30,
      });
    });

    expect(mocks.rememberRecipientAddress).toHaveBeenCalledWith(WORKER_PKH, WORKER_ADDRESS);
    expect(mocks.createStreamTx).toHaveBeenCalledWith(
      session.wallet,
      expect.objectContaining({
        senderPkh: WORKER_PKH,
        recipientPkh: WORKER_PKH,
        totalLovelace: 100_000_000,
        days: 30,
      }),
    );
    expect(tx.sign).toHaveBeenCalled();
    expect(tx.submit).toHaveBeenCalled();
    expect(mocks.clearProviderCache).toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
    expect(result.current.pendingCreate).toMatchObject({
      recipient: WORKER_PKH,
      total: 100_000_000,
      phase: "indexing",
    });
    expect(result.current.error).toBeNull();
  });

  it("rechaza un monto fuera de rango antes de construir", async () => {
    const { result } = renderHook(() => useStreams(session));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      await result.current.create({
        recipientAddress: WORKER_ADDRESS,
        totalLovelace: 1,
        days: 30,
      });
    });

    expect(result.current.error).toBe("The stream amount is out of range.");
    expect(mocks.createStreamTx).not.toHaveBeenCalled();
  });

  it("rechaza una dirección de trabajador inválida", async () => {
    const { result } = renderHook(() => useStreams(session));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      await result.current.create({
        recipientAddress: "no-es-direccion",
        totalLovelace: 100_000_000,
        days: 30,
      });
    });

    expect(result.current.error).toBe(
      "The address is not valid. Copy it from the employee's wallet; it must start with addr_test1.",
    );
    expect(mocks.createStreamTx).not.toHaveBeenCalled();
  });

  it("muestra el error cuando la creación falla", async () => {
    mocks.createStreamTx.mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useStreams(session));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      await result.current.create({
        recipientAddress: WORKER_ADDRESS,
        totalLovelace: 100_000_000,
        days: 30,
      });
    });

    expect(result.current.error).toBe(
      "We could not complete the operation. Try again in a few seconds.",
    );
    expect(result.current.errorDetail).toContain("Error: boom");
  });

  it("cobra un stream firmando y refrescando la cadena", async () => {
    const tx = built();
    mocks.claimStreamTx.mockResolvedValue(tx);
    const { result } = renderHook(() => useStreams(session));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      await result.current.claim(viewStream());
    });

    expect(mocks.claimStreamTx).toHaveBeenCalledWith(
      session.wallet,
      expect.objectContaining({ sender: COMPANY_PKH, recipient: WORKER_PKH }),
      WORKER_ADDRESS,
      expect.objectContaining({ onProgress: expect.any(Function) }),
    );
    expect(tx.sign).toHaveBeenCalled();
    expect(tx.submit).toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
  });

  it("no cobra un stream que no viene de la cadena", async () => {
    const { result } = renderHook(() => useStreams(session));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      await result.current.claim(viewStream({ utxo: undefined }));
    });

    expect(result.current.error).toBe("This stream does not come from the chain.");
    expect(mocks.claimStreamTx).not.toHaveBeenCalled();
  });

  it("si la entrega es ambigua y el stream aparece, no reporta error", async () => {
    mocks.claimStreamTx.mockRejectedValue(
      new Error("the ledger refused the transaction, and no delivery may have gone through"),
    );
    const other = chainStream({
      utxo: {
        input: { txHash: "bb".repeat(32), outputIndex: 0 },
        output: {
          address: SCRIPT_ADDRESS,
          amount: [{ unit: "lovelace", quantity: "50000000" }],
          plutusData: "d87980",
        },
      },
    });
    mocks.fetchStreams
      .mockResolvedValueOnce([chainStream()])
      .mockResolvedValue([chainStream(), other]);

    const { result } = renderHook(() => useStreams(session));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      await result.current.claim(viewStream());
    });

    await waitFor(() => expect(result.current.error).toBeNull());
    expect(result.current.streams).toHaveLength(2);
  });

  it("cancela un stream usando la dirección de pago del trabajador", async () => {
    const tx = built();
    mocks.cancelStreamTx.mockResolvedValue(tx);
    mocks.fetchStreams.mockReset();
    mocks.fetchStreams.mockResolvedValueOnce([chainStream()]).mockResolvedValue([]);
    const { result } = renderHook(() => useStreams(session));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      await result.current.cancel(viewStream());
    });

    expect(mocks.recipientPaymentAddress).toHaveBeenCalledWith(WORKER_PKH);
    expect(mocks.cancelStreamTx).toHaveBeenCalledWith(
      session.wallet,
      expect.objectContaining({ sender: COMPANY_PKH }),
      WORKER_ADDRESS,
      expect.objectContaining({ onProgress: expect.any(Function) }),
    );
    expect(tx.sign).toHaveBeenCalled();
    expect(tx.submit).toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
    expect(result.current.streams).toEqual([]);
  });

  it("reporta el error de una cancelación", async () => {
    mocks.cancelStreamTx.mockRejectedValue(new Error("Network Error"));
    const { result } = renderHook(() => useStreams(session));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      await result.current.cancel(viewStream());
    });

    expect(result.current.error).toBe(
      "We could not reach the network. Check your connection and try again.",
    );
  });

  it("refresca en segundo plano cuando la cadena indexa el stream nuevo", async () => {
    vi.useFakeTimers();
    try {
      const tx = built();
      mocks.createStreamTx.mockResolvedValue(tx);
      const old = chainStream();
      const fresh = chainStream({
        utxo: {
          input: { txHash: "bb".repeat(32), outputIndex: 0 },
          output: {
            address: SCRIPT_ADDRESS,
            amount: [{ unit: "lovelace", quantity: "50000000" }],
            plutusData: "d87980",
          },
        },
      });
      mocks.fetchStreams.mockReset();
      mocks.fetchStreams
        .mockResolvedValueOnce([old])
        .mockResolvedValueOnce([old])
        .mockResolvedValue([old, fresh]);

      const { result } = renderHook(() => useStreams(session));
      await act(async () => {
        await vi.runAllTimersAsync();
      });
      expect(result.current.streams).toHaveLength(1);

      await act(async () => {
        await result.current.create({
          recipientAddress: WORKER_ADDRESS,
          totalLovelace: 100_000_000,
          days: 30,
        });
      });
      expect(result.current.streams).toHaveLength(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
      expect(result.current.streams).toHaveLength(2);
      expect(result.current.pendingCreate).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
