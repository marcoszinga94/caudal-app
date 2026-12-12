import { deserializeAddress } from "@meshsdk/core";

import { toCsv } from "./csv";
import { MAX_STREAM_LOVELACE, MIN_STREAM_LOVELACE, toAda, toLovelace } from "./model";
import {
  DEFAULT_MEMBER_AMOUNT_LOVELACE,
  DEFAULT_MEMBER_DAYS,
  MAX_TEAM_SIZE,
  type TeamMember,
} from "./team";

// Parser y validador del CSV de nómina. Es puro: no lee archivos ni toca la
// cadena. La red se pasa explícitamente para que los tests sean deterministas.

export type TeamNetwork = "preprod" | "mainnet";

export type TeamErrorCode =
  | "empty_file"
  | "missing_columns"
  | "too_many_rows"
  | "missing_name"
  | "missing_address"
  | "invalid_address"
  | "wrong_network"
  | "invalid_amount"
  | "amount_range"
  | "invalid_days"
  | "days_range"
  | "duplicate_address";

export type TeamCsvRow = {
  /** Línea del archivo, contando la cabecera. */
  line: number;
  name: string;
  address: string;
  account: string;
  amountLovelace: number;
  days: number;
  valid: boolean;
  errors: TeamErrorCode[];
};

export type TeamCsvPreview = {
  rows: TeamCsvRow[];
  valid: TeamCsvRow[];
  invalid: TeamCsvRow[];
  /** Errores del archivo completo (cabecera, tamaño, vacío). */
  errors: TeamErrorCode[];
  totalLovelace: number;
  monthlyLovelace: number;
  /** No se detectó cabecera: se usó el orden name,address,amount_ada,days. */
  headerless: boolean;
};

const emptyPreview = (errors: TeamErrorCode[]): TeamCsvPreview => ({
  rows: [],
  valid: [],
  invalid: [],
  errors,
  totalLovelace: 0,
  monthlyLovelace: 0,
  headerless: false,
});

const normalizeHeader = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

const NAME_HEADERS = ["name", "nombre", "empleado", "employee", "trabajador", "label", "alias"];
const ADDRESS_HEADERS = [
  "address",
  "direccion",
  "wallet",
  "billetera",
  "worker_address",
  "employee_address",
];
const ACCOUNT_HEADERS = ["account", "cuenta", "cuenta_interna", "internal_account"];
const AMOUNT_HEADERS = [
  "amount_ada",
  "amount",
  "monto",
  "monto_ada",
  "ada",
  "total",
  "salario",
  "salary",
  "sueldo",
];
const DAYS_HEADERS = [
  "days",
  "dias",
  "duracion",
  "duration",
  "plazo",
  "duration_days",
  "duracion_dias",
];

const findColumn = (header: readonly string[], aliases: readonly string[]): number =>
  header.findIndex((column) => aliases.includes(column));

/**
 * Parser CSV/TSV RFC 4180 mínimo: comillas, comillas escapadas, comas, punto y
 * coma o tabulación. Descarta filas vacías y el BOM de Excel.
 */
export type CsvDelimiter = "," | ";" | "\t";

const countOutsideQuotes = (line: string, delimiter: string): number => {
  let count = 0;
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        index += 1;
        continue;
      }
      quoted = !quoted;
    } else if (!quoted && char === delimiter) {
      count += 1;
    }
  }
  return count;
};

/** Elige el delimitador con más apariciones en la cabecera, fuera de comillas. */
export function detectDelimiter(input: string): CsvDelimiter {
  const firstLine = input.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0] ?? "";
  const candidates: CsvDelimiter[] = [",", ";", "\t"];
  let best: CsvDelimiter = ",";
  let bestCount = 0;
  for (const candidate of candidates) {
    const count = countOutsideQuotes(firstLine, candidate);
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

export function parseDelimited(input: string, delimiter: CsvDelimiter): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      cell = "";
      if (row.some((value) => value.trim().length > 0)) rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }

  row.push(cell);
  if (row.some((value) => value.trim().length > 0)) rows.push(row);
  return rows;
}

/** Autodetecta coma, punto y coma o tabulación. */
export function parseCsv(input: string): string[][] {
  return parseDelimited(input, detectDelimiter(input));
}

const parseAmount = (value: string): number | null => {
  const cleaned = value
    .replace(/ada/gi, "")
    .replace(/[^\d.,-]/g, "")
    .trim();
  if (cleaned.length === 0) return null;

  // "1.234,56" (es) y "1,234.56" (en) son ambos válidos; el último separador
  // es el decimal. Con un solo separador, también es decimal.
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;
  if (lastComma >= 0 && lastDot >= 0) {
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (lastComma >= 0) {
    normalized = cleaned.replace(",", ".");
  }

  const ada = Number(normalized);
  if (!Number.isFinite(ada) || ada <= 0) return null;
  const lovelace = toLovelace(ada);
  if (!Number.isSafeInteger(lovelace)) return null;
  return lovelace;
};

const parseDays = (value: string): number | null => {
  const days = Number(value.trim());
  return Number.isInteger(days) ? days : null;
};

/**
 * Lee y valida el CSV de nómina. `name` y `address` son obligatorios; monto y
 * días usan los valores por defecto si la columna no existe o la celda está
 * vacía.
 */
export function parseTeamCsv(text: string, network: TeamNetwork): TeamCsvPreview {
  const table = parseCsv(text);
  if (table.length === 0) return emptyPreview(["empty_file"]);

  const firstRow = table[0].map(normalizeHeader);
  const headerAliases = new Set([
    ...NAME_HEADERS,
    ...ADDRESS_HEADERS,
    ...ACCOUNT_HEADERS,
    ...AMOUNT_HEADERS,
    ...DAYS_HEADERS,
  ]);
  const headerHits = firstRow.filter((cell) => headerAliases.has(cell)).length;
  // Una fila de datos normal no coincide con dos alias de cabecera. Si no hay
  // cabecera, se asume el orden por defecto: name,address,amount_ada,days.
  const hasHeader = headerHits >= 2 || (headerHits >= 1 && table[0].length === 1);
  const header = hasHeader ? firstRow : ["name", "address", "amount_ada", "days"];

  const nameIndex = findColumn(header, NAME_HEADERS);
  const addressIndex = findColumn(header, ADDRESS_HEADERS);
  if (nameIndex < 0 || addressIndex < 0) return emptyPreview(["missing_columns"]);

  const amountIndex = findColumn(header, AMOUNT_HEADERS);
  const daysIndex = findColumn(header, DAYS_HEADERS);
  const accountIndex = findColumn(header, ACCOUNT_HEADERS);
  const data = hasHeader ? table.slice(1) : table;
  if (data.length === 0) return emptyPreview(["empty_file"]);
  if (data.length > MAX_TEAM_SIZE) return emptyPreview(["too_many_rows"]);

  const seen = new Set<string>();
  const parsed: TeamCsvRow[] = data.map((cells, index) => {
    const errors: TeamErrorCode[] = [];
    const name = (cells[nameIndex] ?? "").trim();
    const address = (cells[addressIndex] ?? "").trim();
    const account = accountIndex >= 0 ? (cells[accountIndex] ?? "").trim() : "";
    const amountCell = amountIndex >= 0 ? (cells[amountIndex] ?? "").trim() : "";
    const daysCell = daysIndex >= 0 ? (cells[daysIndex] ?? "").trim() : "";

    if (!name) errors.push("missing_name");
    if (!address) {
      errors.push("missing_address");
    } else {
      const expectedPrefix = network === "mainnet" ? "addr1" : "addr_test1";
      if (!address.startsWith(expectedPrefix)) {
        errors.push("wrong_network");
      } else {
        try {
          const { pubKeyHash } = deserializeAddress(address);
          if (!pubKeyHash) errors.push("invalid_address");
        } catch {
          errors.push("invalid_address");
        }
      }
    }

    let amountLovelace = DEFAULT_MEMBER_AMOUNT_LOVELACE;
    if (amountCell.length > 0) {
      const parsedAmount = parseAmount(amountCell);
      if (parsedAmount === null) {
        errors.push("invalid_amount");
      } else if (parsedAmount < MIN_STREAM_LOVELACE || parsedAmount > MAX_STREAM_LOVELACE) {
        errors.push("amount_range");
      } else {
        amountLovelace = parsedAmount;
      }
    }

    let days = DEFAULT_MEMBER_DAYS;
    if (daysCell.length > 0) {
      const parsedDays = parseDays(daysCell);
      if (parsedDays === null) {
        errors.push("invalid_days");
      } else if (parsedDays < 1 || parsedDays > 365) {
        errors.push("days_range");
      } else {
        days = parsedDays;
      }
    }

    return {
      line: index + 2,
      name,
      address,
      account,
      amountLovelace,
      days,
      valid: errors.length === 0,
      errors,
    };
  });

  // La duplicación se evalúa solo entre filas que ya son válidas: una fila
  // rota no debe invalidar la fila buena que trae la misma dirección.
  const rows = parsed.map((row) => {
    if (row.errors.length > 0) return row;
    const key = row.address.toLowerCase();
    if (seen.has(key)) return { ...row, valid: false, errors: ["duplicate_address" as const] };
    seen.add(key);
    return row;
  });

  const valid = rows.filter((row) => row.valid);
  const totalLovelace = valid.reduce((total, row) => total + row.amountLovelace, 0);
  const monthlyLovelace = valid.reduce(
    (total, row) => total + Math.round((row.amountLovelace * 30) / row.days),
    0,
  );

  return {
    rows,
    valid,
    invalid: rows.filter((row) => !row.valid),
    errors: [],
    totalLovelace,
    monthlyLovelace,
    headerless: !hasHeader,
  };
}

/** Plantilla descargable; no incluye una fila de ejemplo para no confundir. */
export const teamTemplateCsv = (): string => "name,address,account,amount_ada,days\r\n";

/** Exporta el equipo actual con el mismo esquema del import. */
export function teamToCsv(members: readonly TeamMember[]): string {
  return toCsv(members, [
    { header: "name", value: (member) => member.name },
    { header: "address", value: (member) => member.address },
    { header: "account", value: (member) => member.account },
    { header: "amount_ada", value: (member) => toAda(member.amountLovelace) },
    { header: "days", value: (member) => member.days },
  ]);
}
