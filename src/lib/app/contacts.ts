// Contactos de la empresa: destinatarios frecuentes con nombre, apellido,
// cuenta y dirección. No son secretos y viven en este navegador, igual que los
// alias del admin.

export type Contact = {
  id: string;
  firstName: string;
  lastName: string;
  account: string;
  address: string;
};

export type ContactInput = {
  id?: string;
  firstName: string;
  lastName: string;
  account?: string;
  address: string;
};

export const CONTACTS_KEY = "caudal:contacts";

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `contact-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const isContact = (value: unknown): value is Contact => {
  if (!value || typeof value !== "object") return false;
  const contact = value as Record<string, unknown>;
  return (
    typeof contact.id === "string" &&
    typeof contact.firstName === "string" &&
    typeof contact.lastName === "string" &&
    typeof contact.account === "string" &&
    typeof contact.address === "string"
  );
};

function persist(contacts: Contact[]): void {
  try {
    if (contacts.length === 0) {
      window.localStorage.removeItem(CONTACTS_KEY);
      return;
    }
    window.localStorage.setItem(CONTACTS_KEY, JSON.stringify(contacts));
  } catch {
    // Storage bloqueado: los contactos valen solo durante la sesión.
  }
}

export function listContacts(): Contact[] {
  try {
    const raw = window.localStorage.getItem(CONTACTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isContact) : [];
  } catch {
    return [];
  }
}

/**
 * Crea o actualiza un contacto. Devuelve la lista completa ya persistida.
 * Sin nombre, apellido y dirección no se guarda: el contacto no serviría para
 * transferir.
 */
export function saveContact(input: ContactInput): Contact[] {
  const current = listContacts();
  const firstName = text(input.firstName);
  const lastName = text(input.lastName);
  const address = text(input.address);
  if (!firstName || !lastName || !address) return current;

  const contact: Contact = {
    id: text(input.id) || newId(),
    firstName,
    lastName,
    account: text(input.account),
    address,
  };
  const exists = current.some((item) => item.id === contact.id);
  const next = exists
    ? current.map((item) => (item.id === contact.id ? contact : item))
    : [...current, contact];
  persist(next);
  return next;
}

export function removeContact(id: string): Contact[] {
  const next = listContacts().filter((contact) => contact.id !== id);
  persist(next);
  return next;
}

export const contactName = (contact: Contact): string =>
  `${contact.firstName} ${contact.lastName}`.trim() || contact.account || contact.address;
