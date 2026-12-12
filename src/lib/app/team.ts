import { MAX_STREAM_LOVELACE, MIN_STREAM_LOVELACE, toAda } from "./model";

// Equipo de la empresa: la única entidad para nómina y contactos.
//
// Cada miembro guarda nombre, dirección, cuenta interna opcional y los valores
// por defecto para abrir una stream. Vive solo en este navegador y no crea
// transacciones.

export type TeamMember = {
  id: string;
  name: string;
  address: string;
  /** Cuenta interna o texto libre; puede estar vacía. */
  account: string;
  /** Monto por defecto de la stream, en lovelace. */
  amountLovelace: number;
  /** Duración por defecto de la stream, en días. */
  days: number;
};

export type TeamInput = Omit<TeamMember, "id"> & { id?: string };

export const TEAM_KEY = "caudal:team";
export const LEGACY_ROSTER_KEY = "caudal:roster";
export const LEGACY_CONTACTS_KEY = "caudal:contacts";
export const MAX_TEAM_SIZE = 500;
export const DEFAULT_MEMBER_AMOUNT_LOVELACE = 600_000_000;
export const DEFAULT_MEMBER_DAYS = 30;

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `member-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const isValidAmount = (value: number): boolean =>
  Number.isSafeInteger(value) && value >= MIN_STREAM_LOVELACE && value <= MAX_STREAM_LOVELACE;

const isValidDays = (value: number): boolean =>
  Number.isInteger(value) && value >= 1 && value <= 365;

const sanitizeMember = (value: unknown): TeamMember | null => {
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
    account: text(row.account),
    amountLovelace,
    days,
  };
};

export function normalizeMembers(values: readonly unknown[]): TeamMember[] {
  return values
    .map(sanitizeMember)
    .filter((member): member is TeamMember => member !== null)
    .slice(0, MAX_TEAM_SIZE);
}

const readRaw = (key: string): unknown => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
};

const readArray = (key: string): unknown[] => {
  const raw = readRaw(key);
  return Array.isArray(raw) ? raw : [];
};

const writeTeam = (members: TeamMember[]): boolean => {
  try {
    if (members.length === 0) {
      window.localStorage.removeItem(TEAM_KEY);
    } else {
      window.localStorage.setItem(TEAM_KEY, JSON.stringify(members));
    }
    return true;
  } catch {
    // Storage bloqueado: el equipo vale solo durante la sesión.
    return false;
  }
};

const contactName = (contact: Record<string, unknown>, address: string): string => {
  const name = `${text(contact.firstName)} ${text(contact.lastName)}`.trim();
  return name || `${address.slice(0, 10)}…`;
};

/**
 * Migra `caudal:roster` (nómina) y `caudal:contacts` (contactos) a `caudal:team`.
 * Los datos del roster tienen prioridad; los contactos aportan nombre y cuenta.
 * Las claves viejas se borran solo si el guardado nuevo tuvo éxito.
 */
function migrateLegacyTeam(): TeamMember[] {
  const roster = readArray(LEGACY_ROSTER_KEY);
  const contacts = readArray(LEGACY_CONTACTS_KEY);
  if (roster.length === 0 && contacts.length === 0) return [];

  const byAddress = new Map<string, TeamMember>();

  for (const item of roster) {
    const member = sanitizeMember(item);
    if (member) byAddress.set(member.address.toLowerCase(), member);
  }

  for (const item of contacts) {
    if (!item || typeof item !== "object") continue;
    const contact = item as Record<string, unknown>;
    const address = text(contact.address);
    if (!address) continue;
    const key = address.toLowerCase();
    const existing = byAddress.get(key);
    if (existing) {
      byAddress.set(key, {
        ...existing,
        name: existing.name || contactName(contact, address),
        account: existing.account || text(contact.account),
      });
    } else {
      byAddress.set(key, {
        id: newId(),
        name: contactName(contact, address),
        address,
        account: text(contact.account),
        amountLovelace: DEFAULT_MEMBER_AMOUNT_LOVELACE,
        days: DEFAULT_MEMBER_DAYS,
      });
    }
  }

  const migrated = [...byAddress.values()].slice(0, MAX_TEAM_SIZE);
  if (writeTeam(migrated)) {
    try {
      window.localStorage.removeItem(LEGACY_ROSTER_KEY);
      window.localStorage.removeItem(LEGACY_CONTACTS_KEY);
    } catch {
      // Si no se pueden borrar, la migración ya está guardada.
    }
  }
  return migrated;
}

/** Lee el equipo; si no existe, intenta migrar las dos claves anteriores. */
export function listTeam(): TeamMember[] {
  const raw = readRaw(TEAM_KEY);
  if (raw !== null) {
    const members = normalizeMembers(Array.isArray(raw) ? raw : []);
    if (members.length > 0) return members;
  }
  return migrateLegacyTeam();
}

export function saveTeam(values: readonly unknown[]): TeamMember[] {
  const members = normalizeMembers(values);
  writeTeam(members);
  return members;
}

/** Agrega o actualiza por dirección; una dirección existente conserva su id. */
export function mergeTeam(
  current: readonly TeamMember[],
  incoming: readonly TeamMember[],
): TeamMember[] {
  const byAddress = new Map<string, TeamMember>();
  for (const member of normalizeMembers(current)) {
    byAddress.set(member.address.toLowerCase(), member);
  }
  for (const member of normalizeMembers(incoming)) {
    const key = member.address.toLowerCase();
    const existing = byAddress.get(key);
    byAddress.set(key, existing ? { ...member, id: existing.id } : member);
  }
  return [...byAddress.values()].slice(0, MAX_TEAM_SIZE);
}

/** Crea o edita un miembro. Si la dirección ya existe, actualiza ese miembro. */
export function upsertMember(current: readonly TeamMember[], input: TeamInput): TeamMember[] {
  const member = sanitizeMember({ ...input, id: input.id ?? "" });
  if (!member) return normalizeMembers(current);
  const list = normalizeMembers(current);
  if (input.id) {
    return list.map((item) => (item.id === input.id ? { ...member, id: input.id } : item));
  }
  const existing = list.find((item) => item.address.toLowerCase() === member.address.toLowerCase());
  if (existing) {
    return list.map((item) => (item.id === existing.id ? { ...member, id: existing.id } : item));
  }
  return [...list, member];
}

export function removeMember(current: readonly TeamMember[], id: string): TeamMember[] {
  return current.filter((member) => member.id !== id);
}

export function teamTotals(members: readonly TeamMember[]): {
  count: number;
  amountLovelace: number;
  monthlyLovelace: number;
} {
  const amountLovelace = members.reduce((total, member) => total + member.amountLovelace, 0);
  const monthlyLovelace = members.reduce(
    (total, member) => total + Math.round((member.amountLovelace * 30) / member.days),
    0,
  );
  return { count: members.length, amountLovelace, monthlyLovelace };
}

export const memberAmountAda = (member: TeamMember): string => String(toAda(member.amountLovelace));
