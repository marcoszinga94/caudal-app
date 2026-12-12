// Tipos del Pasaporte de ingresos de Caudal.
//
// El pasaporte es una atestación firmada por la wallet del trabajador sobre
// datos que ya son públicos en Cardano. No mueve fondos ni crea estado
// on-chain: solo empaqueta un historial verificable para que un tercero pueda
// recomputarlo y comprobar la firma.

export const PASSPORT_TYPE = "caudal.payroll.passport";
export const PASSPORT_VERSION = 1;

/** Red soportada por el pasaporte. Hoy la app opera en preprod. */
export type PassportNetwork = "preprod" | "mainnet";

export type PayrollStreamStatus = "active" | "closed";

/**
 * Una stream reconstruida desde la cadena. `earned` es lo devengado a la fecha
 * de la foto: `snapshotAt` si sigue activa, `closedAt` si ya cerró.
 */
export type PayrollStream = {
  /** Identidad estable: `seedTx#seedIndex`, o un fallback si falta el seed. */
  key: string;
  /** Asset name del NFT de recibo (hex). */
  receipt: string;
  seedTx: string;
  seedIndex: number;
  sender: string;
  recipient: string;
  total: number;
  start: number;
  end: number;
  /** Lo ya cobrado (solo tiene sentido en streams activas). */
  withdrawn: number;
  status: PayrollStreamStatus;
  closedAt: number | null;
  /** Lovelace devengados hasta `snapshotAt` o `closedAt`. */
  earned: number;
};

export type PassportMetrics = {
  /** Total devengado por el trabajador en el período. */
  earnedLovelace: number;
  /** Parte ya cobrada o liquidada al cierre. */
  settledLovelace: number;
  /** Disponible para cobrar en streams activas. */
  claimableLovelace: number;
  /** Total comprometido en las streams del período. */
  contractedLovelace: number;
  streams: number;
  activeStreams: number;
  closedStreams: number;
  employers: number;
  firstPayroll: string | null;
  lastPayroll: string | null;
  daysCovered: number;
  averageMonthlyLovelace: number;
};

export type PassportStreamRecord = {
  receipt: string;
  seedTx: string;
  seedIndex: number;
  sender: string;
  total: number;
  start: string;
  end: string;
  status: PayrollStreamStatus;
  closedAt: string | null;
  earnedLovelace: number;
  withdrawnLovelace: number;
};

/**
 * Payload que se canonicaliza y se firma. `streams` y `senders` son opcionales:
 * el modo privado los omite y deja solo los agregados.
 */
export type PassportPayload = {
  type: typeof PASSPORT_TYPE;
  version: typeof PASSPORT_VERSION;
  network: PassportNetwork;
  worker: { pkh: string; address: string };
  protocol: { scriptAddress: string; receiptPolicy: string };
  /** Instante de la última lectura on-chain (ISO 8601). */
  snapshotAt: string;
  metrics: PassportMetrics;
  streams?: PassportStreamRecord[];
  senders?: string[];
  /** Hashes de las transacciones usadas como ancla. */
  sources: string[];
};

/** Lo que devuelve `wallet.signData` (CIP-30 / CIP-8). */
export type PassportSignature = { signature: string; key: string };

export type PassportEnvelope = {
  payload: PassportPayload;
  signature: PassportSignature;
};

/** Datos del deployment contra los que se valida un pasaporte. */
export type PassportExpected = {
  network: PassportNetwork;
  scriptAddress: string;
  receiptPolicy: string;
};

export type PassportVerifyError =
  "signature_invalid" | "signature_error" | "worker_address" | "network" | "script" | "policy";

export type PassportVerification = {
  signature: "valid" | "invalid" | "error";
  binding: {
    network: boolean;
    script: boolean;
    policy: boolean;
    worker: boolean;
  };
  errors: PassportVerifyError[];
};

/** Métricas que el verificador compara contra la cadena. */
export type PassportMetricKey = keyof PassportMetrics;

export type PassportChainCheck = {
  status: "match" | "mismatch" | "unavailable";
  recomputed: PassportMetrics | null;
  mismatches: PassportMetricKey[];
  error?: string;
};

/** Una stream reconstruida más las tx que la anclan. */
export type PayrollHistory = {
  streams: PayrollStream[];
  sources: string[];
};
