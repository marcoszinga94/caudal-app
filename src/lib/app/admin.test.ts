import { afterEach, describe, expect, it } from "vitest";

import { makeViewStream } from "../../test/fixtures";
import {
  ALIAS_KEY,
  labelFor,
  listAliases,
  saveAlias,
  shortPkh,
  summarizeCompanies,
  summarizeProtocol,
  summarizeWorkers,
} from "./admin";

const COMPANY_A = "aa".repeat(28);
const COMPANY_B = "bb".repeat(28);
const WORKER_1 = "11".repeat(28);
const WORKER_2 = "22".repeat(28);

const streams = [
  makeViewStream({
    id: "a",
    sender: COMPANY_A,
    recipient: WORKER_1,
    total: 600_000_000,
    withdrawn: 100_000_000,
    start: 1_000,
    end: 2_000,
  }),
  makeViewStream({
    id: "b",
    sender: COMPANY_A,
    recipient: WORKER_2,
    total: 300_000_000,
    withdrawn: 50_000_000,
    start: 500,
    end: 2_500,
  }),
  makeViewStream({
    id: "c",
    sender: COMPANY_B,
    recipient: WORKER_1,
    total: 150_000_000,
    withdrawn: 0,
    start: 100,
    end: 900,
  }),
  makeViewStream({
    id: "d",
    sender: COMPANY_B,
    recipient: WORKER_2,
    total: 50_000_000,
    withdrawn: 25_000_000,
    start: 200,
    end: 800,
    status: "cancelled",
  }),
];

afterEach(() => {
  window.localStorage.clear();
});

describe("admin", () => {
  it("agrupa empresas por sender y ordena por volumen", () => {
    const companies = summarizeCompanies(streams);
    expect(companies.map((company) => company.pkh)).toEqual([COMPANY_A, COMPANY_B]);
    expect(companies[0]).toMatchObject({
      streams: 2,
      active: 2,
      workers: 2,
      total: 900_000_000,
      withdrawn: 150_000_000,
      start: 500,
      end: 2_500,
    });
    expect(companies[1]).toMatchObject({
      streams: 2,
      active: 1,
      workers: 2,
      total: 200_000_000,
      withdrawn: 25_000_000,
    });
  });

  it("lista los trabajadores de una empresa", () => {
    const workers = summarizeWorkers(streams, COMPANY_A);
    expect(workers.map((worker) => worker.pkh)).toEqual([WORKER_1, WORKER_2]);
    expect(workers[0]).toMatchObject({ streams: 1, total: 600_000_000 });
    expect(workers[1]).toMatchObject({ streams: 1, total: 300_000_000 });
    expect(summarizeWorkers(streams, "no-existe")).toEqual([]);
  });

  it("resume el protocolo sin duplicar wallets", () => {
    expect(summarizeProtocol(streams)).toEqual({
      companies: 2,
      workers: 2,
      streams: 4,
      active: 3,
      total: 1_100_000_000,
      withdrawn: 175_000_000,
      start: 100,
      end: 2_500,
    });
  });

  it("acorta PKHs y aplica alias", () => {
    expect(shortPkh(COMPANY_A)).toBe(`${COMPANY_A.slice(0, 8)}…${COMPANY_A.slice(-4)}`);
    expect(shortPkh("corto")).toBe("corto");
    expect(shortPkh("")).toBe("—");
    expect(labelFor(COMPANY_A, {})).toBe(shortPkh(COMPANY_A));
    expect(labelFor(COMPANY_A, { [COMPANY_A]: "Acme" })).toBe("Acme");
    expect(labelFor(COMPANY_A, { [COMPANY_A]: "   " })).toBe(shortPkh(COMPANY_A));
  });

  it("guarda, actualiza y borra alias en localStorage", () => {
    expect(listAliases()).toEqual({});
    expect(saveAlias(COMPANY_A, " Acme ")).toEqual({ [COMPANY_A]: "Acme" });
    expect(listAliases()).toEqual({ [COMPANY_A]: "Acme" });

    expect(saveAlias(COMPANY_A, "")).toEqual({});
    expect(listAliases()).toEqual({});
  });

  it("ignora un almacenamiento inválido", () => {
    window.localStorage.setItem(ALIAS_KEY, "no-es-json");
    expect(listAliases()).toEqual({});

    window.localStorage.setItem(ALIAS_KEY, JSON.stringify([1, 2]));
    expect(listAliases()).toEqual({});

    window.localStorage.setItem(ALIAS_KEY, JSON.stringify({ a: 1, b: "B" }));
    expect(listAliases()).toEqual({ b: "B" });
  });
});
