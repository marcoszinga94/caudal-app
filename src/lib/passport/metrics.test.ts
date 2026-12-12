import { describe, expect, it } from "vitest";

import { DAY_MS, buildPassportPayload, payrollMetrics } from "./metrics";
import type { PayrollStream } from "./types";

const stream = (overrides: Partial<PayrollStream> = {}): PayrollStream => ({
  key: "seed#0",
  receipt: "receipt",
  seedTx: "seed",
  seedIndex: 0,
  sender: "company",
  recipient: "worker",
  total: 600_000_000,
  start: 0,
  end: 30 * DAY_MS,
  withdrawn: 0,
  status: "active",
  closedAt: null,
  earned: 0,
  ...overrides,
});

const base = {
  workerPkh: "worker-pkh",
  workerAddress: "addr_test1worker",
  network: "preprod" as const,
  scriptAddress: "addr_test1script",
  receiptPolicy: "policy",
};

describe("payrollMetrics", () => {
  it("suma devengado, cobrado y disponible de activas y cerradas", () => {
    const snapshotAt = 15 * DAY_MS;
    const metrics = payrollMetrics(
      [
        stream({ earned: 300_000_000, withdrawn: 100_000_000 }),
        stream({
          key: "seed#1",
          sender: "other-company",
          total: 300_000_000,
          earned: 100_000_000,
          withdrawn: 100_000_000,
          status: "closed",
          closedAt: 10 * DAY_MS,
        }),
      ],
      snapshotAt,
    );

    expect(metrics).toMatchObject({
      earnedLovelace: 400_000_000,
      settledLovelace: 200_000_000,
      claimableLovelace: 200_000_000,
      contractedLovelace: 900_000_000,
      streams: 2,
      activeStreams: 1,
      closedStreams: 1,
      employers: 2,
      daysCovered: 15,
      averageMonthlyLovelace: 800_000_000,
    });
    expect(metrics.firstPayroll).toBe(new Date(0).toISOString());
    expect(metrics.lastPayroll).toBe(new Date(15 * DAY_MS).toISOString());
  });

  it("no cuenta dos veces lo cobrado en una stream activa", () => {
    const metrics = payrollMetrics(
      [stream({ earned: 100_000_000, withdrawn: 100_000_000 })],
      15 * DAY_MS,
    );
    expect(metrics.settledLovelace).toBe(100_000_000);
    expect(metrics.claimableLovelace).toBe(0);
  });

  it("devuelve ceros y fechas nulas sin streams", () => {
    expect(payrollMetrics([], 1_000)).toEqual({
      earnedLovelace: 0,
      settledLovelace: 0,
      claimableLovelace: 0,
      contractedLovelace: 0,
      streams: 0,
      activeStreams: 0,
      closedStreams: 0,
      employers: 0,
      firstPayroll: null,
      lastPayroll: null,
      daysCovered: 0,
      averageMonthlyLovelace: 0,
    });
  });
});

describe("buildPassportPayload", () => {
  it("incluye el detalle y los empleadores por defecto", () => {
    const payload = buildPassportPayload({
      ...base,
      snapshotAt: 15 * DAY_MS,
      streams: [stream({ earned: 300_000_000, withdrawn: 100_000_000 })],
      sources: ["tx-b", "tx-a", "tx-a"],
    });

    expect(payload.type).toBe("caudal.payroll.passport");
    expect(payload.snapshotAt).toBe(new Date(15 * DAY_MS).toISOString());
    expect(payload.sources).toEqual(["tx-a", "tx-b"]);
    expect(payload.streams).toHaveLength(1);
    expect(payload.streams?.[0]).toMatchObject({
      receipt: "receipt",
      status: "active",
      earnedLovelace: 300_000_000,
    });
    expect(payload.senders).toEqual(["company"]);
  });

  it("el modo privado omite streams y empleadores", () => {
    const payload = buildPassportPayload({
      ...base,
      snapshotAt: 15 * DAY_MS,
      streams: [stream({ earned: 300_000_000 })],
      sources: ["tx-a"],
      privateMode: true,
    });

    expect(payload.streams).toBeUndefined();
    expect(payload.senders).toBeUndefined();
    expect(payload.metrics.earnedLovelace).toBe(300_000_000);
  });
});
