import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Session } from "../lib/app/session";
import PayrollPassport from "./PayrollPassport";

const mocks = vi.hoisted(() => ({
  store: {
    streams: [] as unknown[],
    metrics: null as null | {
      earnedLovelace: number;
      settledLovelace: number;
      claimableLovelace: number;
      contractedLovelace: number;
      streams: number;
      activeStreams: number;
      closedStreams: number;
      employers: number;
      firstPayroll: string | null;
      lastPayroll: string | null;
      daysCovered: number;
      averageMonthlyLovelace: number;
    },
    snapshotAt: Date.UTC(2026, 11, 11, 12, 0, 0),
    sources: [] as string[],
    loading: false,
    signing: false,
    error: null as string | null,
    envelope: null as unknown,
    privateMode: false,
    setPrivateMode: vi.fn(),
    refresh: vi.fn(async () => {}),
    sign: vi.fn(async () => {}),
  },
}));

vi.mock("../lib/app/usePayrollPassport", () => ({
  usePayrollPassport: () => mocks.store,
}));
vi.mock("../i18n/context", () => ({
  useI18n: () => ({ locale: "en", t: {} }),
}));

const session: Session = {
  wallet: {} as never,
  address: "addr_test1worker",
  pkh: "worker-pkh",
  roles: ["trabajador"],
};

const stream = {
  key: "seed#0",
  receipt: "receipt",
  seedTx: "seed",
  seedIndex: 0,
  sender: "company",
  recipient: "worker-pkh",
  total: 600_000_000,
  start: Date.UTC(2026, 11, 1),
  end: Date.UTC(2026, 11, 31),
  withdrawn: 100_000_000,
  status: "active" as const,
  closedAt: null,
  earned: 300_000_000,
};

const metrics = {
  earnedLovelace: 300_000_000,
  settledLovelace: 100_000_000,
  claimableLovelace: 200_000_000,
  contractedLovelace: 600_000_000,
  streams: 1,
  activeStreams: 1,
  closedStreams: 0,
  employers: 1,
  firstPayroll: "2026-12-01T00:00:00.000Z",
  lastPayroll: "2026-12-11T12:00:00.000Z",
  daysCovered: 10,
  averageMonthlyLovelace: 900_000_000,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.store.streams = [stream];
  mocks.store.metrics = metrics;
  mocks.store.sources = ["aa".repeat(32)];
  mocks.store.loading = false;
  mocks.store.signing = false;
  mocks.store.error = null;
  mocks.store.envelope = null;
  mocks.store.privateMode = false;
});

describe("PayrollPassport", () => {
  it("muestra las métricas y permite firmar", () => {
    render(
      <PayrollPassport session={session} scriptAddress="addr_test1script" nftPolicyId="policy" />,
    );

    expect(screen.getByRole("heading", { name: "Payroll Passport" })).toBeInTheDocument();
    expect(screen.getByText(/300\.00 ADA/)).toBeInTheDocument();
    expect(screen.getByText(/200\.00 ADA/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /sign passport/i }));
    expect(mocks.store.sign).toHaveBeenCalledTimes(1);
  });

  it("activa el modo privado y refresca el historial", () => {
    render(
      <PayrollPassport session={session} scriptAddress="addr_test1script" nftPolicyId="policy" />,
    );

    fireEvent.click(screen.getByRole("checkbox"));
    expect(mocks.store.setPrivateMode).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole("button", { name: /refresh history/i }));
    expect(mocks.store.refresh).toHaveBeenCalledTimes(1);
  });

  it("deshabilita la firma sin historial", () => {
    mocks.store.streams = [];
    mocks.store.metrics = { ...metrics, streams: 0, earnedLovelace: 0 };
    render(
      <PayrollPassport session={session} scriptAddress="addr_test1script" nftPolicyId="policy" />,
    );
    expect(screen.getByRole("button", { name: /sign passport/i })).toBeDisabled();
    expect(screen.getByText(/no payroll history/i)).toBeInTheDocument();
  });

  it("muestra el error del hook", () => {
    mocks.store.error = "boom";
    render(
      <PayrollPassport session={session} scriptAddress="addr_test1script" nftPolicyId="policy" />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("boom");
  });
});
