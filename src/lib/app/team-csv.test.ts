import { describe, expect, it } from "vitest";

import { COMPANY_ADDRESS, WORKER_ADDRESS } from "../../test/fixtures";
import { detectDelimiter, parseCsv, parseTeamCsv, teamTemplateCsv, teamToCsv } from "./team-csv";
import type { TeamMember } from "./team";

const header = "name,address,amount_ada,days";

describe("parseCsv", () => {
  it("parsea comillas, comas, comillas escapadas y saltos de línea", () => {
    const rows = parseCsv(
      '\uFEFFname,address,note\r\n"Pérez, Ana",addr_test1,"línea 1\r\nlínea 2"\r\n"Juan ""JP""",addr_test2,ok\r\n',
    );
    expect(rows).toEqual([
      ["name", "address", "note"],
      ["Pérez, Ana", "addr_test1", "línea 1\r\nlínea 2"],
      ['Juan "JP"', "addr_test2", "ok"],
    ]);
  });

  it("descarta filas vacías y maneja un final sin salto", () => {
    expect(parseCsv("a,b\n\n1,2\n\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
    expect(parseCsv("a,b\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("autodetecta punto y coma y tabulación", () => {
    expect(detectDelimiter("name;address;amount_ada;days\nAna;addr;600;30")).toBe(";");
    expect(detectDelimiter("name\taddress\tamount_ada\tdays\nAna\taddr\t600\t30")).toBe("\t");
    expect(detectDelimiter("name,address,amount_ada,days\nAna,addr,600,30")).toBe(",");
    expect(detectDelimiter("single")).toBe(",");

    expect(parseCsv("name;address\nAna;addr")).toEqual([
      ["name", "address"],
      ["Ana", "addr"],
    ]);
    expect(parseCsv("name\taddress\nAna\taddr")).toEqual([
      ["name", "address"],
      ["Ana", "addr"],
    ]);
  });
});

describe("parseTeamCsv", () => {
  it("valida filas y calcula totales", () => {
    const preview = parseTeamCsv(
      [header, `Ana,${WORKER_ADDRESS},600,30`, `Juan,${COMPANY_ADDRESS},450,15`].join("\n"),
      "preprod",
    );

    expect(preview.errors).toEqual([]);
    expect(preview.valid).toHaveLength(2);
    expect(preview.invalid).toHaveLength(0);
    expect(preview.headerless).toBe(false);
    expect(preview.totalLovelace).toBe(1_050_000_000);
    expect(preview.monthlyLovelace).toBe(1_500_000_000);
  });

  it("acepta datos sin cabecera con el orden por defecto", () => {
    const preview = parseTeamCsv(`AnaRojas;${WORKER_ADDRESS};500,50;30`, "preprod");
    expect(preview.headerless).toBe(true);
    expect(preview.valid).toHaveLength(1);
    expect(preview.valid[0]).toMatchObject({
      name: "AnaRojas",
      amountLovelace: 500_500_000,
      days: 30,
    });
  });

  it("acepta datos sin cabecera con solo nombre y dirección", () => {
    const preview = parseTeamCsv(`AnaRojas;${WORKER_ADDRESS}`, "preprod");
    expect(preview.headerless).toBe(true);
    expect(preview.valid[0]).toMatchObject({ amountLovelace: 600_000_000, days: 30 });
  });

  it("acepta CSV con punto y coma y decimales con coma", () => {
    const preview = parseTeamCsv(
      ["nombre;direccion;monto;dias", `"Pérez; Ana";${WORKER_ADDRESS};600,50;30`].join("\n"),
      "preprod",
    );
    expect(preview.errors).toEqual([]);
    expect(preview.valid).toHaveLength(1);
    expect(preview.valid[0]).toMatchObject({
      name: "Pérez; Ana",
      amountLovelace: 600_500_000,
      days: 30,
    });
  });

  it("acepta TSV pegado desde Excel o Sheets", () => {
    const preview = parseTeamCsv(
      ["name\taddress\tamount_ada\tdays", `Ana\t${WORKER_ADDRESS}\t600\t30`].join("\n"),
      "preprod",
    );
    expect(preview.errors).toEqual([]);
    expect(preview.valid).toHaveLength(1);
    expect(preview.valid[0]).toMatchObject({ name: "Ana", amountLovelace: 600_000_000 });
  });

  it("acepta decimales con coma entre comillas en CSV de coma", () => {
    const preview = parseTeamCsv(
      ["name,address,amount_ada,days", `Ana,${WORKER_ADDRESS},"600,50",30`].join("\n"),
      "preprod",
    );
    expect(preview.valid[0].amountLovelace).toBe(600_500_000);
  });

  it("acepta alias en español y valores por defecto", () => {
    const preview = parseTeamCsv(
      ["nombre,direccion,monto,dias", `Ana,${WORKER_ADDRESS},`, `Juan,${COMPANY_ADDRESS},450`].join(
        "\n",
      ),
      "preprod",
    );
    expect(preview.valid).toHaveLength(2);
    expect(preview.valid[0]).toMatchObject({ amountLovelace: 600_000_000, days: 30 });
    expect(preview.valid[1]).toMatchObject({ amountLovelace: 450_000_000, days: 30 });
  });

  it("usa los valores por defecto si faltan las columnas de monto y días", () => {
    const preview = parseTeamCsv(`name,address\nAna,${WORKER_ADDRESS}`, "preprod");
    expect(preview.valid[0]).toMatchObject({ amountLovelace: 600_000_000, days: 30 });
  });

  it("marca errores por fila", () => {
    const preview = parseTeamCsv(
      [
        header,
        `,${WORKER_ADDRESS},600,30`,
        `Ana,,600,30`,
        `Ana,addr_test1invalid,600,30`,
        `Ana,${WORKER_ADDRESS},abc,30`,
        `Ana,${COMPANY_ADDRESS},1,30`,
        `Ana,${COMPANY_ADDRESS},600,0`,
        `Ana,${COMPANY_ADDRESS},600,30.5`,
        `Ana,${COMPANY_ADDRESS},600,30`,
        `Otra,${COMPANY_ADDRESS},600,30`,
      ].join("\n"),
      "preprod",
    );

    expect(preview.valid).toHaveLength(1);
    expect(preview.invalid.map((row) => row.errors)).toEqual([
      ["missing_name"],
      ["missing_address"],
      ["invalid_address"],
      ["invalid_amount"],
      ["amount_range"],
      ["days_range"],
      ["invalid_days"],
      ["duplicate_address"],
    ]);
  });

  it("detecta una dirección de otra red", () => {
    const preview = parseTeamCsv(`${header}\nAna,${WORKER_ADDRESS},600,30`, "mainnet");
    expect(preview.invalid[0].errors).toContain("wrong_network");
  });

  it("reporta errores de archivo", () => {
    expect(parseTeamCsv("", "preprod").errors).toEqual(["empty_file"]);
    expect(parseTeamCsv("name\nAna", "preprod").errors).toEqual(["missing_columns"]);
    expect(parseTeamCsv(header, "preprod").errors).toEqual(["empty_file"]);

    const tooMany = [header, ...Array.from({ length: 501 }, () => `Ana,${WORKER_ADDRESS},600,30`)];
    expect(parseTeamCsv(tooMany.join("\n"), "preprod").errors).toEqual(["too_many_rows"]);
  });

  it("lee y exporta la cuenta interna", () => {
    const preview = parseTeamCsv(
      ["name,address,account,amount_ada,days", `Ana,${WORKER_ADDRESS},Nómina,600,30`].join("\n"),
      "preprod",
    );
    expect(preview.valid[0]).toMatchObject({ account: "Nómina" });

    const csv = teamToCsv([
      {
        id: "1",
        name: "Ana",
        address: WORKER_ADDRESS,
        account: "Nómina",
        amountLovelace: 600_000_000,
        days: 30,
      },
    ]);
    expect(csv).toContain("Nómina");
  });

  it("exporta una plantilla y el equipo con el mismo esquema", () => {
    expect(teamTemplateCsv()).toBe("name,address,account,amount_ada,days\r\n");
    const members: TeamMember[] = [
      {
        id: "1",
        name: "Ana",
        address: WORKER_ADDRESS,
        account: "Nómina",
        amountLovelace: 600_000_000,
        days: 30,
      },
    ];
    const csv = teamToCsv(members);
    expect(csv.split("\r\n")[0]).toBe("name,address,account,amount_ada,days");
    expect(csv).toContain("Ana");
    expect(csv).toContain("600");
  });
});
