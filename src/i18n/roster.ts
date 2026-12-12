import type { Locale } from "./index";

export interface RosterCopy {
  title: string;
  body: string;
  noPayments: string;
  upload: string;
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
  clear: string;
  fileName: (name: string) => string;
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
  employees: (count: number) => string;
  labels: {
    line: string;
    name: string;
    address: string;
    amount: string;
    days: string;
    status: string;
    actions: string;
  };
  rowStatus: { valid: string; invalid: string };
  remove: string;
  removeAria: (name: string) => string;
  errors: Record<string, string>;
  readError: string;
  max: (max: number) => string;
  addressHint: string;
  ada: string;
}

const en: RosterCopy = {
  title: "Payroll",
  body: "Upload your team once. Caudal keeps a local roster with each employee's wallet, default amount and duration. No stream is opened and no funds move.",
  noPayments: "Local roster only. This does not sign transactions or create streams.",
  upload: "Upload employees",
  chooseFile: "Choose a file",
  paste: "Paste data",
  pasteHint:
    "Copy the range from Excel or Google Sheets (TSV) or paste CSV/TSV. The delimiter is detected automatically.",
  pastePlaceholder: "name;address;amount_ada;days\nAna;addr_test1...;600;30",
  pastePreview: "Preview",
  pastedData: "Pasted data",
  cancelPaste: "Cancel",
  fileHint: "CSV or TSV with name, address and optional amount_ada and days.",
  template: "Download template",
  export: "Export roster",
  clear: "Clear",
  fileName: (name) => `File: ${name}`,
  previewTitle: "Preview",
  summary: (count, total, monthly) =>
    `${count} ${count === 1 ? "valid employee" : "valid employees"} · ${total} ADA per period · ${monthly} ADA monthly equivalent`,
  headerless: "No header detected: using name, address, amount_ada and days.",
  totalPeriod: "Total per period",
  monthly: "Monthly equivalent",
  importMode: "Import mode",
  merge: "Add or update by address",
  replace: "Replace the current roster",
  import: (count) => `Import ${count} ${count === 1 ? "employee" : "employees"}`,
  imported: (count) => `${count} ${count === 1 ? "employee" : "employees"} imported.`,
  empty: "No employees yet. Upload a CSV to get started.",
  employees: (count) => `${count} ${count === 1 ? "employee" : "employees"}`,
  labels: {
    line: "Line",
    name: "Name",
    address: "Address",
    amount: "Amount",
    days: "Days",
    status: "Status",
    actions: "Actions",
  },
  rowStatus: { valid: "valid", invalid: "invalid" },
  remove: "Remove",
  removeAria: (name) => `Remove ${name} from the payroll`,
  errors: {
    empty_file: "The file is empty.",
    missing_columns: "The file must include the name and address columns.",
    too_many_rows: "The file exceeds the maximum of 500 employees.",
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
  max: (max) => `Up to ${max} employees per file.`,
  addressHint: "Preprod addresses start with addr_test1.",
  ada: "ADA",
};

const es: RosterCopy = {
  title: "Nómina",
  body: "Cargue su equipo una vez. Caudal guarda una nómina local con la wallet de cada empleado, el monto y la duración por defecto. No se abre ninguna stream ni se mueve dinero.",
  noPayments: "Solo nómina local. Esto no firma transacciones ni crea streams.",
  upload: "Subir empleados",
  chooseFile: "Elegir un archivo",
  paste: "Pegar datos",
  pasteHint:
    "Copie el rango desde Excel o Google Sheets (TSV) o pegue CSV/TSV. El delimitador se autodetecta.",
  pastePlaceholder: "name;address;amount_ada;days\nAna;addr_test1...;600;30",
  pastePreview: "Previsualizar",
  pastedData: "Datos pegados",
  cancelPaste: "Cancelar",
  fileHint: "CSV o TSV con name, address y, opcionalmente, amount_ada y days.",
  template: "Descargar plantilla",
  export: "Exportar nómina",
  clear: "Limpiar",
  fileName: (name) => `Archivo: ${name}`,
  previewTitle: "Vista previa",
  summary: (count, total, monthly) =>
    `${count} ${count === 1 ? "empleado válido" : "empleados válidos"} · ${total} ADA por período · ${monthly} ADA equivalente mensual`,
  headerless: "No se detectó cabecera: se usa name, address, amount_ada y days.",
  totalPeriod: "Total por período",
  monthly: "Equivalente mensual",
  importMode: "Modo de importación",
  merge: "Agregar o actualizar por dirección",
  replace: "Reemplazar la nómina actual",
  import: (count) => `Importar ${count} ${count === 1 ? "empleado" : "empleados"}`,
  imported: (count) => `${count} ${count === 1 ? "empleado importado" : "empleados importados"}.`,
  empty: "Todavía no hay empleados. Suba un CSV para empezar.",
  employees: (count) => `${count} ${count === 1 ? "empleado" : "empleados"}`,
  labels: {
    line: "Línea",
    name: "Nombre",
    address: "Dirección",
    amount: "Monto",
    days: "Días",
    status: "Estado",
    actions: "Acciones",
  },
  rowStatus: { valid: "válida", invalid: "inválida" },
  remove: "Quitar",
  removeAria: (name) => `Quitar a ${name} de la nómina`,
  errors: {
    empty_file: "El archivo está vacío.",
    missing_columns: "Faltan las columnas name y address.",
    too_many_rows: "El archivo supera el máximo de 500 empleados.",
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
  max: (max) => `Hasta ${max} empleados por archivo.`,
  addressHint: "Las direcciones de preprod empiezan con addr_test1.",
  ada: "ADA",
};

export const rosterCopy: Record<Locale, RosterCopy> = { en, es };
