import { beforeEach, describe, expect, it } from "vitest";

import {
  MAX_ROSTER_SIZE,
  ROSTER_KEY,
  listEmployees,
  mergeEmployees,
  normalizeEmployees,
  removeEmployee,
  rosterTotals,
  saveEmployees,
  type Employee,
} from "./roster";

const employee = (overrides: Partial<Employee> = {}): Employee => ({
  id: "employee-1",
  name: "Ana",
  address: "addr_test1worker",
  amountLovelace: 600_000_000,
  days: 30,
  ...overrides,
});

beforeEach(() => {
  window.localStorage.clear();
});

describe("roster storage", () => {
  it("empieza vacío y persiste la lista", () => {
    expect(listEmployees()).toEqual([]);

    saveEmployees([employee()]);
    expect(listEmployees()).toHaveLength(1);
    expect(listEmployees()[0]).toMatchObject({
      name: "Ana",
      address: "addr_test1worker",
      amountLovelace: 600_000_000,
      days: 30,
    });
  });

  it("descarta entradas inválidas y corta el tope", () => {
    const many = Array.from({ length: MAX_ROSTER_SIZE + 5 }, (_, index) =>
      employee({ id: `e-${index}`, address: `addr_test1worker${index}` }),
    );
    expect(saveEmployees(many)).toHaveLength(MAX_ROSTER_SIZE);

    const invalid = normalizeEmployees([
      { name: "", address: "addr", amountLovelace: 1, days: 1 },
      employee({ amountLovelace: 1 }),
      employee({ days: 0 }),
      employee({ address: "" }),
      employee({ id: "ok" }),
    ]);
    expect(invalid).toHaveLength(1);
    expect(invalid[0].id).toBe("ok");
  });

  it("ignora JSON corrupto y entradas viejas", () => {
    window.localStorage.setItem(ROSTER_KEY, "{not json");
    expect(listEmployees()).toEqual([]);

    window.localStorage.setItem(
      ROSTER_KEY,
      JSON.stringify([{ name: "Ana", address: "addr", amountLovelace: 1, days: 1 }, employee()]),
    );
    expect(listEmployees()).toHaveLength(1);
  });
});

describe("mergeEmployees", () => {
  it("actualiza por dirección y conserva el id", () => {
    const current = [employee({ id: "keep-me", name: "Ana" })];
    const merged = mergeEmployees(current, [
      { ...employee({ id: "", name: "Ana Actualizada", amountLovelace: 900_000_000 }) },
      { ...employee({ id: "", name: "Juan", address: "addr_test1juan" }) },
    ]);

    expect(merged).toHaveLength(2);
    const ana = merged.find((item) => item.address === "addr_test1worker");
    expect(ana).toMatchObject({
      id: "keep-me",
      name: "Ana Actualizada",
      amountLovelace: 900_000_000,
    });
    expect(merged.find((item) => item.name === "Juan")?.id).toBeTruthy();
  });

  it("es insensible a mayúsculas en la dirección", () => {
    const current = [employee({ address: "addr_test1AbC" })];
    const merged = mergeEmployees(current, [employee({ id: "", address: "addr_test1abc" })]);
    expect(merged).toHaveLength(1);
    expect(merged[0].address).toBe("addr_test1abc");
    expect(merged[0].id).toBe("employee-1");
  });
});

describe("removeEmployee y totales", () => {
  it("quita por id", () => {
    const current = [employee({ id: "a" }), employee({ id: "b", address: "addr_test1b" })];
    expect(removeEmployee(current, "a").map((item) => item.id)).toEqual(["b"]);
  });

  it("suma el total por período y el equivalente mensual", () => {
    const totals = rosterTotals([
      employee({ amountLovelace: 600_000_000, days: 30 }),
      employee({ id: "b", address: "addr_test1b", amountLovelace: 300_000_000, days: 15 }),
    ]);
    expect(totals).toEqual({
      count: 2,
      amountLovelace: 900_000_000,
      monthlyLovelace: 1_200_000_000,
    });
  });
});
