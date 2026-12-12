// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { COMPANY_PKH, SEED_INDEX, SEED_TX, WORKER_PKH, makeStream } from "../../test/fixtures";
import type { ProtocolEvent } from "./activity";

const mocks = vi.hoisted(() => ({
  fetchStreams: vi.fn(),
  fetchProtocolActivity: vi.fn(),
}));

vi.mock("./chain", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./chain")>()),
  fetchStreams: mocks.fetchStreams,
}));
vi.mock("./activity", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./activity")>()),
  fetchProtocolActivity: mocks.fetchProtocolActivity,
}));

import { ACTIVITY_MAX } from "./activity";
import { buildPayrollHistory, fetchPayrollHistory } from "./payroll";

const DAY = 86_400_000;
const SNAPSHOT = 15 * DAY;

const active = () =>
  makeStream({ total: 600_000_000, start: 0, end: 30 * DAY, withdrawn: 100_000_000 });

const event = (overrides: Partial<ProtocolEvent> = {}): ProtocolEvent => ({
  txHash: "tx-close",
  slot: 1,
  time: 10 * DAY,
  action: "cancel",
  sender: COMPANY_PKH,
  recipient: WORKER_PKH,
  total: 300_000_000,
  start: 0,
  end: 30 * DAY,
  withdrawn: 0,
  remaining: 0,
  fee: 0,
  seedTx: "ee".repeat(32),
  seedIndex: 0,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("buildPayrollHistory", () => {
  it("combina streams activas y cerradas, y ancla sus tx", () => {
    const history = buildPayrollHistory([active()], [event()], WORKER_PKH, SNAPSHOT);

    expect(history.streams).toHaveLength(2);
    const [open, closed] = history.streams;
    expect(open).toMatchObject({
      key: `${SEED_TX}#${SEED_INDEX}`,
      status: "active",
      earned: 300_000_000,
      withdrawn: 100_000_000,
      closedAt: null,
    });
    expect(closed).toMatchObject({
      key: `${"ee".repeat(32)}#0`,
      status: "closed",
      earned: 100_000_000,
      withdrawn: 100_000_000,
      closedAt: 10 * DAY,
    });
    expect(history.sources).toEqual(
      expect.arrayContaining([active().utxo.input.txHash, "tx-close"]),
    );
  });

  it("ignora eventos de otro trabajador o posteriores a la foto", () => {
    const history = buildPayrollHistory(
      [],
      [
        event({ txHash: "other-worker", recipient: "someone-else" }),
        event({ txHash: "future", time: SNAPSHOT + 1 }),
      ],
      WORKER_PKH,
      SNAPSHOT,
    );
    expect(history.streams).toEqual([]);
    expect(history.sources).toEqual([]);
  });

  it("no duplica una stream que sigue activa y ya tiene evento de cierre", () => {
    const stream = active();
    const history = buildPayrollHistory(
      [stream],
      [event({ seedTx: SEED_TX, seedIndex: SEED_INDEX })],
      WORKER_PKH,
      SNAPSHOT,
    );
    expect(history.streams).toHaveLength(1);
    expect(history.streams[0].status).toBe("active");
  });

  it("descarta una stream que todavía no existía en la foto", () => {
    const future = makeStream({ start: SNAPSHOT + 1, end: SNAPSHOT + 30 * DAY });
    expect(buildPayrollHistory([future], [], WORKER_PKH, SNAPSHOT).streams).toEqual([]);
  });

  it("una cancelación con devengo cero no inventa ingresos", () => {
    const history = buildPayrollHistory(
      [],
      [event({ time: 1, start: DAY, end: 30 * DAY })],
      WORKER_PKH,
      SNAPSHOT,
    );
    expect(history.streams[0].earned).toBe(0);
    expect(history.streams[0].withdrawn).toBe(0);
  });
});

describe("fetchPayrollHistory", () => {
  it("lee activas y actividad con el límite del historial", async () => {
    mocks.fetchStreams.mockResolvedValue([active()]);
    mocks.fetchProtocolActivity.mockResolvedValue([event()]);

    const history = await fetchPayrollHistory("addr_test1script", "policy", WORKER_PKH, SNAPSHOT);

    expect(mocks.fetchStreams).toHaveBeenCalledWith("addr_test1script", "policy");
    expect(mocks.fetchProtocolActivity).toHaveBeenCalledWith(
      "addr_test1script",
      "policy",
      ACTIVITY_MAX,
    );
    expect(history.streams).toHaveLength(2);
  });
});
