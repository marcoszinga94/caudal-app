import { beforeEach, describe, expect, it } from "vitest";

import {
  MAX_TEAM_SIZE,
  TEAM_KEY,
  listTeam,
  mergeTeam,
  normalizeMembers,
  removeMember,
  teamTotals,
  saveTeam,
  upsertMember,
  type TeamMember,
} from "./team";

const member = (overrides: Partial<TeamMember> = {}): TeamMember => ({
  id: "member-1",
  name: "Ana",
  address: "addr_test1worker",
  account: "",
  amountLovelace: 600_000_000,
  days: 30,
  ...overrides,
});

beforeEach(() => {
  window.localStorage.clear();
});

describe("team storage", () => {
  it("empieza vacío y persiste la lista", () => {
    expect(listTeam()).toEqual([]);

    saveTeam([member()]);
    expect(listTeam()).toHaveLength(1);
    expect(listTeam()[0]).toMatchObject({
      name: "Ana",
      address: "addr_test1worker",
      amountLovelace: 600_000_000,
      days: 30,
    });
  });

  it("descarta entradas inválidas y corta el tope", () => {
    const many = Array.from({ length: MAX_TEAM_SIZE + 5 }, (_, index) =>
      member({ id: `e-${index}`, address: `addr_test1worker${index}` }),
    );
    expect(saveTeam(many)).toHaveLength(MAX_TEAM_SIZE);

    const invalid = normalizeMembers([
      { name: "", address: "addr", amountLovelace: 1, days: 1 },
      member({ amountLovelace: 1 }),
      member({ days: 0 }),
      member({ address: "" }),
      member({ id: "ok" }),
    ]);
    expect(invalid).toHaveLength(1);
    expect(invalid[0].id).toBe("ok");
  });

  it("ignora JSON corrupto y entradas viejas", () => {
    window.localStorage.setItem(TEAM_KEY, "{not json");
    expect(listTeam()).toEqual([]);

    window.localStorage.setItem(
      TEAM_KEY,
      JSON.stringify([{ name: "Ana", address: "addr", amountLovelace: 1, days: 1 }, member()]),
    );
    expect(listTeam()).toHaveLength(1);
  });

  it("migra roster y contactos a un solo equipo", () => {
    window.localStorage.setItem(
      "caudal:roster",
      JSON.stringify([
        {
          id: "roster-1",
          name: "Ana",
          address: "addr_test1worker",
          amountLovelace: 600_000_000,
          days: 30,
        },
      ]),
    );
    window.localStorage.setItem(
      "caudal:contacts",
      JSON.stringify([
        {
          id: "contact-1",
          firstName: "Ana",
          lastName: "Pérez",
          account: "Nómina",
          address: "addr_test1worker",
        },
        {
          id: "contact-2",
          firstName: "Juan",
          lastName: "Gómez",
          account: "Legajo 2",
          address: "addr_test1juan",
        },
      ]),
    );

    const team = listTeam();
    expect(team).toHaveLength(2);
    expect(team.find((item) => item.address === "addr_test1worker")).toMatchObject({
      name: "Ana",
      account: "Nómina",
      amountLovelace: 600_000_000,
      days: 30,
    });
    expect(team.find((item) => item.address === "addr_test1juan")).toMatchObject({
      name: "Juan Gómez",
      account: "Legajo 2",
      amountLovelace: 600_000_000,
      days: 30,
    });
    expect(window.localStorage.getItem(TEAM_KEY)).not.toBeNull();
    expect(window.localStorage.getItem("caudal:roster")).toBeNull();
    expect(window.localStorage.getItem("caudal:contacts")).toBeNull();
  });
});

describe("mergeTeam", () => {
  it("actualiza por dirección y conserva el id", () => {
    const current = [member({ id: "keep-me", name: "Ana" })];
    const merged = mergeTeam(current, [
      { ...member({ id: "", name: "Ana Actualizada", amountLovelace: 900_000_000 }) },
      { ...member({ id: "", name: "Juan", address: "addr_test1juan" }) },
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
    const current = [member({ address: "addr_test1AbC" })];
    const merged = mergeTeam(current, [member({ id: "", address: "addr_test1abc" })]);
    expect(merged).toHaveLength(1);
    expect(merged[0].address).toBe("addr_test1abc");
    expect(merged[0].id).toBe("member-1");
  });
});

describe("removeMember y totales", () => {
  it("quita por id", () => {
    const current = [member({ id: "a" }), member({ id: "b", address: "addr_test1b" })];
    expect(removeMember(current, "a").map((item) => item.id)).toEqual(["b"]);
  });

  it("crea y edita miembros sin duplicar la dirección", () => {
    const created = upsertMember([], {
      name: "Ana",
      address: "addr_test1worker",
      account: "Nómina",
      amountLovelace: 600_000_000,
      days: 30,
    });
    expect(created).toHaveLength(1);

    const updated = upsertMember(created, {
      id: created[0].id,
      name: "Ana Actualizada",
      address: "addr_test1worker",
      account: "Nómina 2",
      amountLovelace: 700_000_000,
      days: 20,
    });
    expect(updated).toHaveLength(1);
    expect(updated[0]).toMatchObject({
      id: created[0].id,
      name: "Ana Actualizada",
      account: "Nómina 2",
      amountLovelace: 700_000_000,
      days: 20,
    });

    const byAddress = upsertMember(updated, {
      name: "Otra",
      address: "addr_test1worker",
      account: "",
      amountLovelace: 800_000_000,
      days: 30,
    });
    expect(byAddress).toHaveLength(1);
    expect(byAddress[0].id).toBe(created[0].id);
    expect(byAddress[0].name).toBe("Otra");
  });

  it("suma el total por período y el equivalente mensual", () => {
    const totals = teamTotals([
      member({ amountLovelace: 600_000_000, days: 30 }),
      member({ id: "b", address: "addr_test1b", amountLovelace: 300_000_000, days: 15 }),
    ]);
    expect(totals).toEqual({
      count: 2,
      amountLovelace: 900_000_000,
      monthlyLovelace: 1_200_000_000,
    });
  });
});
