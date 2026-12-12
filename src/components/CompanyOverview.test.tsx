import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { COMPANY_ADDRESS, COMPANY_PKH, WORKER_ADDRESS, WORKER_PKH } from "../test/fixtures";
import type { ViewStream } from "../lib/app/model";
import type { TeamMember } from "../lib/app/team";
import { I18nProvider } from "../i18n/context";
import CompanyOverview from "./CompanyOverview";

const DAY = 86_400_000;

const members: TeamMember[] = [
  {
    id: "a",
    name: "Ana",
    address: WORKER_ADDRESS,
    account: "Nómina",
    amountLovelace: 600_000_000,
    days: 30,
  },
  {
    id: "b",
    name: "Juan",
    address: COMPANY_ADDRESS,
    account: "",
    amountLovelace: 300_000_000,
    days: 15,
  },
];

const stream: ViewStream = {
  id: "tx#0",
  sender: COMPANY_PKH,
  recipient: WORKER_PKH,
  total: 600_000_000,
  start: 0,
  end: 30 * DAY,
  withdrawn: 100_000_000,
  status: "active",
  seedTx: "seed",
  seedIndex: 0,
};

const renderOverview = (streams: ViewStream[] = [stream]) =>
  render(
    <I18nProvider locale="en">
      <CompanyOverview members={members} streams={streams} now={15 * DAY} />
    </I18nProvider>,
  );

describe("CompanyOverview", () => {
  it("muestra nómina, streams, cobertura y próximo cierre", () => {
    renderOverview();

    expect(screen.getByRole("heading", { name: "Company overview" })).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("1,200.00 ADA")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("500.00 ADA")).toBeInTheDocument();
    expect(screen.getByText("200.00 ADA")).toBeInTheDocument();
    expect(screen.getByText("100.00 ADA")).toBeInTheDocument();
    expect(screen.getByText("1 / 2 with a stream")).toBeInTheDocument();
    expect(screen.getByText("1 without a stream")).toBeInTheDocument();
    expect(screen.getByText("15d 0h")).toBeInTheDocument();
  });

  it("muestra guiones y cobertura cero sin streams", () => {
    renderOverview([]);
    expect(screen.getByText("0 / 2 with a stream")).toBeInTheDocument();
    expect(screen.getByText("2 without a stream")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});
