import { describe, expect, it } from "vitest";

import type { ProtocolEvent } from "../cardano/activity";
import type { CompanySummary, WorkerSummary } from "./admin";
import { activityCsv, companiesCsv, csvFilename, toCsv, workersCsv } from "./csv";

const COMPANY: CompanySummary = {
  pkh: "company-pkh",
  streams: 2,
  active: 1,
  workers: 1,
  total: 200_000_000,
  withdrawn: 50_000_000,
  start: Date.UTC(2026, 0, 1),
  end: Date.UTC(2026, 1, 1),
};

const WORKER: WorkerSummary = {
  pkh: "worker-pkh",
  streams: 2,
  active: 1,
  total: 200_000_000,
  withdrawn: 50_000_000,
  start: Date.UTC(2026, 0, 1),
  end: Date.UTC(2026, 1, 1),
};

const EVENT: ProtocolEvent = {
  txHash: "tx-hash",
  slot: 1,
  time: Date.UTC(2026, 0, 2),
  action: "claim",
  sender: "company-pkh",
  recipient: "worker-pkh",
  total: 200_000_000,
  start: Date.UTC(2025, 11, 1),
  end: Date.UTC(2026, 0, 1),
  withdrawn: 50_000_000,
  remaining: 150_000_000,
  fee: 0,
  seedTx: "seed",
  seedIndex: 0,
};

describe("toCsv", () => {
  it("escapa comas, comillas y saltos de línea", () => {
    const csv = toCsv(
      [
        { name: 'Ada, "la" primera', note: "línea 1\nlínea 2" },
        { name: "Sin problemas", note: null },
      ],
      [
        { header: "Nombre", value: (row) => row.name },
        { header: "Nota", value: (row) => row.note },
      ],
    );

    expect(csv).toBe(
      'Nombre,Nota\r\n"Ada, ""la"" primera","línea 1\nlínea 2"\r\nSin problemas,\r\n',
    );
  });

  it("incluye solo cabecera sin filas", () => {
    expect(toCsv([], [{ header: "A", value: () => 1 }])).toBe("A\r\n");
  });
});

describe("CSV de admin", () => {
  it("exporta empresas con alias y ADA numérico", () => {
    const csv = companiesCsv([COMPANY], { "company-pkh": "Acme" }, "es");
    expect(csv).toContain("Empresa,Payment key hash");
    expect(csv).toContain("Acme,company-pkh,2,1,1,200.000000,50.000000");
  });

  it("exporta trabajadores con empresa y trabajador", () => {
    const csv = workersCsv([{ company: COMPANY, worker: WORKER }], {}, "en");
    expect(csv).toContain("Company,Company PKH,Employee,Employee PKH");
    expect(csv).toContain("company-pkh,company-pkh,worker-pkh,worker-pkh,2,1,200.000000,50.000000");
  });

  it("exporta actividad con acción localizada", () => {
    const csv = activityCsv([EVENT], {}, "es");
    expect(csv).toContain("Fecha,Acción,Transacción");
    expect(csv).toContain("Cobro,tx-hash,company-pkh,company-pkh,worker-pkh,worker-pkh");
    expect(csv).toContain("200.000000,50.000000,150.000000,0.000000");
  });
});

describe("csvFilename", () => {
  it("usa la fecha ISO", () => {
    expect(csvFilename("companies", new Date("2026-12-11T12:00:00Z"))).toBe(
      "caudal-companies-2026-12-11.csv",
    );
  });
});
