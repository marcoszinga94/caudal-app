import { MAX_STREAM_LOVELACE, MIN_STREAM_LOVELACE, toAda } from "./model";

// Nómina de la empresa: empleados con nombre, dirección y valores por defecto
// para abrir una stream más adelante. Vive solo en este navegador, igual que
// los contactos. No crea transacciones ni mueve fondos.

export type Employee = {
  id: string;
  name: string;
  address: string;
  /** Monto por defecto de la stream, en lovelace. */
  amountLovelace: number;
  /** Duración por defecto de la stream, en días. */
  days: number;
};

export const ROSTER_KEY = "caudal:roster";
export const MAX_ROSTER_SIZE = 500;
export const DEFAULT_EMPLOYEE_AMOUNT_LOVELACE = 600_000_000;
export const DEFAULT_EMPLOYEE_DAYS = 30;

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `employee-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const isValidAmount = (value: number): boolean =>
  Number.isSafeInteger(value) && value >= MIN_STREAM_LOVELACE && value <= MAX_STREAM_LOVELACE;

const isValidDays = (value: number): boolean =>
  Number.isInteger(value) && value >= 1 && value <= 365;

const sanitize = (value: unknown): Employee | null => {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const name = text(row.name);
  const address = text(row.address);
  const amountLovelace = Number(row.amountLovelace);
  const days = Number(row.days);
  if (!name || !address || !isValidAmount(amountLovelace) || !isValidDays(days)) return null;
  return {
    id: text(row.id) || newId(),
    name,
    address,
    amountLovelace,
    days,
  };
};

/** Normaliza una lista importada: descarta filas inválidas y corta el tope. */
export function normalizeEmployees(values: readonly unknown[]): Employee[] {
  return values
    .map(sanitize)
    .filter((employee): employee is Employee => employee !== null)
    .slice(0, MAX_ROSTER_SIZE);
}

function persist(employees: Employee[]): void {
  try {
    if (employees.length === 0) {
      window.localStorage.removeItem(ROSTER_KEY);
      return;
    }
    window.localStorage.setItem(ROSTER_KEY, JSON.stringify(employees));
  } catch {
    // Storage bloqueado: la nómina vale solo durante la sesión.
  }
}

export function listEmployees(): Employee[] {
  try {
    const raw = window.localStorage.getItem(ROSTER_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? normalizeEmployees(parsed) : [];
  } catch {
    return [];
  }
}

/** Guarda la lista completa y devuelve lo que quedó persistido. */
export function saveEmployees(values: readonly unknown[]): Employee[] {
  const employees = normalizeEmployees(values);
  persist(employees);
  return employees;
}

/**
 * Agrega o actualiza por dirección. Una dirección existente conserva su id y
 * recibe los valores nuevos; una nueva recibe un id.
 */
export function mergeEmployees(
  current: readonly Employee[],
  incoming: readonly Employee[],
): Employee[] {
  const byAddress = new Map<string, Employee>();
  for (const employee of normalizeEmployees(current)) {
    byAddress.set(employee.address.toLowerCase(), employee);
  }
  for (const employee of normalizeEmployees(incoming)) {
    const key = employee.address.toLowerCase();
    const existing = byAddress.get(key);
    byAddress.set(key, existing ? { ...employee, id: existing.id } : employee);
  }
  return [...byAddress.values()].slice(0, MAX_ROSTER_SIZE);
}

export function removeEmployee(current: readonly Employee[], id: string): Employee[] {
  return current.filter((employee) => employee.id !== id);
}

export function rosterTotals(employees: readonly Employee[]): {
  count: number;
  amountLovelace: number;
  monthlyLovelace: number;
} {
  const amountLovelace = employees.reduce((total, employee) => total + employee.amountLovelace, 0);
  const monthlyLovelace = employees.reduce(
    (total, employee) => total + Math.round((employee.amountLovelace * 30) / employee.days),
    0,
  );
  return { count: employees.length, amountLovelace, monthlyLovelace };
}

export const employeeAmountAda = (employee: Employee): string =>
  String(toAda(employee.amountLovelace));
