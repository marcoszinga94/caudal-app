import type { Locale } from "./index";

export interface TeamCopy {
  title: string;
  body: string;
  noPayments: string;
  chooseFile: string;
  paste: string;
  pasteHint: string;
  pastePlaceholder: string;
  pastePreview: string;
  pastedData: string;
  cancelPaste: string;
  fileHint: string;
  template: string;
  export: string;
  fileName: (name: string) => string;
  max: (max: number) => string;
  addressHint: string;
  previewTitle: string;
  summary: (count: number, total: string, monthly: string) => string;
  headerless: string;
  totalPeriod: string;
  monthly: string;
  importMode: string;
  merge: string;
  replace: string;
  import: (count: number) => string;
  imported: (count: number) => string;
  empty: string;
  members: (count: number) => string;
  labels: {
    line: string;
    name: string;
    account: string;
    address: string;
    amount: string;
    days: string;
    status: string;
    available: string;
    actions: string;
  };
  rowStatus: { valid: string; invalid: string; active: string; idle: string };
  use: string;
  useAria: (name: string) => string;
  edit: string;
  editAria: (name: string) => string;
  remove: string;
  removeAria: (name: string) => string;
  form: {
    add: string;
    addTitle: string;
    editTitle: string;
    name: string;
    namePlaceholder: string;
    account: string;
    accountPlaceholder: string;
    address: string;
    addressPlaceholder: string;
    amount: string;
    days: string;
    save: string;
    cancel: string;
    required: string;
    invalidAddress: string;
    invalidAmount: string;
    invalidDays: string;
    saved: string;
  };
  errors: Record<string, string>;
  readError: string;
  ada: string;
  overview: {
    title: string;
    body: string;
    team: string;
    monthlyPayroll: string;
    activeStreams: string;
    locked: string;
    accrued: string;
    paid: string;
    coverage: string;
    nextClose: string;
    coverageValue: (withStream: number, total: number) => string;
    nextCloseValue: (value: string) => string;
    idle: (count: number) => string;
  };
}

const en: TeamCopy = {
  title: "Team",
  body: "Payroll and contacts in one place. Import the team from CSV/TSV or paste data; no streams are created and no funds move.",
  noPayments: "Local team only. This does not sign transactions or create streams.",
  chooseFile: "Choose a file",
  paste: "Paste data",
  pasteHint:
    "Copy the range from Excel or Google Sheets (TSV) or paste CSV/TSV. The delimiter is detected automatically.",
  pastePlaceholder: "name;address;account;amount_ada;days\nAna;addr_test1...;Payroll;600;30",
  pastePreview: "Preview",
  pastedData: "Pasted data",
  cancelPaste: "Cancel",
  fileHint: "CSV or TSV with name, address and optional account, amount_ada and days.",
  template: "Download template",
  export: "Export team",
  fileName: (name) => `File: ${name}`,
  max: (max) => `Up to ${max} members per file.`,
  addressHint: "Preprod addresses start with addr_test1.",
  previewTitle: "Preview",
  summary: (count, total, monthly) =>
    `${count} ${count === 1 ? "valid member" : "valid members"} · ${total} ADA per period · ${monthly} ADA monthly equivalent`,
  headerless: "No header detected: using name, address, amount_ada and days.",
  totalPeriod: "Total per period",
  monthly: "Monthly equivalent",
  importMode: "Import mode",
  merge: "Add or update by address",
  replace: "Replace the current team",
  import: (count) => `Import ${count} ${count === 1 ? "member" : "members"}`,
  imported: (count) => `${count} ${count === 1 ? "member" : "members"} imported.`,
  empty: "No team members yet. Upload a file or add one.",
  members: (count) => `${count} ${count === 1 ? "member" : "members"}`,
  labels: {
    line: "Line",
    name: "Name",
    account: "Account",
    address: "Address",
    amount: "Amount",
    days: "Days",
    status: "Stream",
    available: "Available",
    actions: "Actions",
  },
  rowStatus: { valid: "valid", invalid: "invalid", active: "active", idle: "no stream" },
  use: "Use",
  useAria: (name) => `Use ${name} to open a stream`,
  edit: "Edit",
  editAria: (name) => `Edit ${name}`,
  remove: "Remove",
  removeAria: (name) => `Remove ${name} from the team`,
  form: {
    add: "Add member",
    addTitle: "New team member",
    editTitle: "Edit team member",
    name: "Name",
    namePlaceholder: "Ana Pérez",
    account: "Internal account (optional)",
    accountPlaceholder: "Payroll, employee ID, etc.",
    address: "Wallet address",
    addressPlaceholder: "addr_test1…",
    amount: "Default amount (ADA)",
    days: "Default duration (days)",
    save: "Save member",
    cancel: "Cancel",
    required: "Name and address are required.",
    invalidAddress: "The address is not valid for this network.",
    invalidAmount: "The amount must be between 10 ADA and the allowed maximum.",
    invalidDays: "The duration must be between 1 and 365 days.",
    saved: "Team member saved.",
  },
  errors: {
    empty_file: "The file is empty.",
    missing_columns: "The file must include the name and address columns.",
    too_many_rows: "The file exceeds the maximum of 500 members.",
    missing_name: "The name is missing.",
    missing_address: "The address is missing.",
    invalid_address: "The address is not valid.",
    wrong_network: "The address is not on the configured network.",
    invalid_amount: "The amount is not a valid number.",
    amount_range: "The amount must be between 10 ADA and the allowed maximum.",
    invalid_days: "Days must be an integer.",
    days_range: "Days must be between 1 and 365.",
    duplicate_address: "The address is repeated in the file.",
    read_error: "The file could not be read.",
    unknown: "The row is invalid.",
  },
  readError: "The file could not be read.",
  ada: "ADA",
  overview: {
    title: "Company overview",
    body: "Payroll, active streams and coverage at a glance.",
    team: "Team",
    monthlyPayroll: "Monthly payroll",
    activeStreams: "Active streams",
    locked: "Locked",
    accrued: "Accrued",
    paid: "Paid",
    coverage: "Coverage",
    nextClose: "Next close",
    coverageValue: (withStream, total) => `${withStream} / ${total} with a stream`,
    nextCloseValue: (value) => value,
    idle: (count) => `${count} without a stream`,
  },
};

const es: TeamCopy = {
  title: "Equipo",
  body: "Nómina y contactos en un solo lugar. Cargá el equipo desde un CSV/TSV o pegá datos; no se crean streams ni se mueve dinero.",
  noPayments: "Solo equipo local. No firma transacciones ni crea streams.",
  chooseFile: "Elegir un archivo",
  paste: "Pegar datos",
  pasteHint:
    "Copie el rango desde Excel o Google Sheets (TSV) o pegue CSV/TSV. El delimitador se autodetecta.",
  pastePlaceholder: "name;address;account;amount_ada;days\nAna;addr_test1...;Nómina;600;30",
  pastePreview: "Previsualizar",
  pastedData: "Datos pegados",
  cancelPaste: "Cancelar",
  fileHint: "CSV o TSV con name, address y, opcionalmente, account, amount_ada y days.",
  template: "Descargar plantilla",
  export: "Exportar equipo",
  fileName: (name) => `Archivo: ${name}`,
  max: (max) => `Hasta ${max} miembros por archivo.`,
  addressHint: "Las direcciones de preprod empiezan con addr_test1.",
  previewTitle: "Vista previa",
  summary: (count, total, monthly) =>
    `${count} ${count === 1 ? "miembro válido" : "miembros válidos"} · ${total} ADA por período · ${monthly} ADA equivalente mensual`,
  headerless: "No se detectó cabecera: se usa name, address, amount_ada y days.",
  totalPeriod: "Total por período",
  monthly: "Equivalente mensual",
  importMode: "Modo de importación",
  merge: "Agregar o actualizar por dirección",
  replace: "Reemplazar el equipo actual",
  import: (count) => `Importar ${count} ${count === 1 ? "miembro" : "miembros"}`,
  imported: (count) => `${count} ${count === 1 ? "miembro importado" : "miembros importados"}.`,
  empty: "Todavía no hay miembros. Suba un archivo o agregue uno.",
  members: (count) => `${count} ${count === 1 ? "miembro" : "miembros"}`,
  labels: {
    line: "Línea",
    name: "Nombre",
    account: "Cuenta",
    address: "Dirección",
    amount: "Monto",
    days: "Días",
    status: "Stream",
    available: "Disponible",
    actions: "Acciones",
  },
  rowStatus: { valid: "válida", invalid: "inválida", active: "activa", idle: "sin stream" },
  use: "Usar",
  useAria: (name) => `Usar a ${name} para abrir una stream`,
  edit: "Editar",
  editAria: (name) => `Editar a ${name}`,
  remove: "Quitar",
  removeAria: (name) => `Quitar a ${name} del equipo`,
  form: {
    add: "Agregar miembro",
    addTitle: "Nuevo miembro del equipo",
    editTitle: "Editar miembro del equipo",
    name: "Nombre",
    namePlaceholder: "Ana Pérez",
    account: "Cuenta interna (opcional)",
    accountPlaceholder: "Nómina, legajo, etc.",
    address: "Dirección de la wallet",
    addressPlaceholder: "addr_test1…",
    amount: "Monto por defecto (ADA)",
    days: "Duración por defecto (días)",
    save: "Guardar miembro",
    cancel: "Cancelar",
    required: "Nombre y dirección son obligatorios.",
    invalidAddress: "La dirección no es válida para esta red.",
    invalidAmount: "El monto debe estar entre 10 ADA y el máximo permitido.",
    invalidDays: "La duración debe estar entre 1 y 365 días.",
    saved: "Miembro guardado.",
  },
  errors: {
    empty_file: "El archivo está vacío.",
    missing_columns: "Faltan las columnas name y address.",
    too_many_rows: "El archivo supera el máximo de 500 miembros.",
    missing_name: "Falta el nombre.",
    missing_address: "Falta la dirección.",
    invalid_address: "La dirección no es válida.",
    wrong_network: "La dirección no es de la red configurada.",
    invalid_amount: "El monto no es un número válido.",
    amount_range: "El monto debe estar entre 10 ADA y el máximo permitido.",
    invalid_days: "Los días deben ser un número entero.",
    days_range: "Los días deben estar entre 1 y 365.",
    duplicate_address: "La dirección está repetida en el archivo.",
    read_error: "No se pudo leer el archivo.",
    unknown: "La fila no es válida.",
  },
  readError: "No se pudo leer el archivo.",
  ada: "ADA",
  overview: {
    title: "Resumen de empresa",
    body: "Nómina, streams activas y cobertura en una vista.",
    team: "Equipo",
    monthlyPayroll: "Nómina mensual",
    activeStreams: "Streams activas",
    locked: "Bloqueado",
    accrued: "Devengado",
    paid: "Pagado",
    coverage: "Cobertura",
    nextClose: "Próximo cierre",
    coverageValue: (withStream, total) => `${withStream} / ${total} con stream`,
    nextCloseValue: (value) => value,
    idle: (count) => `${count} sin stream`,
  },
};

export const teamCopy: Record<Locale, TeamCopy> = { en, es };
