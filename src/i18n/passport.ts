import type { Locale } from "./index";

export interface PassportCopy {
  meta: { title: string; description: string };
  page: {
    eyebrow: string;
    title: string;
    body: string;
    back: string;
    appCta: string;
    howTitle: string;
    howBody: string;
    steps: Array<{ title: string; body: string }>;
    privacyTitle: string;
    privacyBody: string;
  };
  labels: {
    earned: string;
    settled: string;
    claimable: string;
    contracted: string;
    streams: string;
    activeStreams: string;
    closedStreams: string;
    employers: string;
    days: string;
    avgMonthly: string;
    firstPayroll: string;
    lastPayroll: string;
    snapshot: string;
    network: string;
    script: string;
    policy: string;
    worker: string;
    status: string;
    active: string;
    closed: string;
    receipt: string;
    total: string;
    sender: string;
    start: string;
    end: string;
    withdrawn: string;
    sources: string;
    explorer: string;
    ada: string;
    noStreams: string;
  };
  worker: {
    title: string;
    body: string;
    refresh: string;
    loading: string;
    sign: string;
    signing: string;
    signed: string;
    signHint: string;
    copy: string;
    copied: string;
    copyError: string;
    download: string;
    verify: string;
    detail: string;
    empty: string;
    privacy: string;
    error: string;
    snapshotAge: (minutes: number) => string;
    privateMode: string;
    privateModeHint: string;
  };
  verifier: {
    title: string;
    body: string;
    placeholder: string;
    verify: string;
    verifying: string;
    clear: string;
    invalid: string;
    signature: string;
    binding: string;
    chain: string;
    valid: string;
    invalidLabel: string;
    match: string;
    mismatch: string;
    unavailable: string;
    notChecked: string;
    errorsTitle: string;
    mismatchesTitle: string;
    noChain: string;
    metrics: string;
    sources: string;
    showRaw: string;
    hideRaw: string;
    privacyNote: string;
    errorCodes: Record<string, string>;
  };
}

const en: PassportCopy = {
  meta: {
    title: "Caudal · Payroll Passport",
    description:
      "Verify a signed proof of income built from Cardano payroll streams. No backend: the signature and the on-chain history are checked independently.",
  },
  page: {
    eyebrow: "Proof of income",
    title: "Your payroll history, portable and verifiable.",
    body: "Caudal turns your on-chain payroll into a wallet-signed passport. A landlord, a lender or another protocol can verify the signature and recompute the numbers from Cardano — without asking Caudal or your employer for permission.",
    back: "Back to the landing page",
    appCta: "Open the app",
    howTitle: "How it works",
    howBody: "Three layers, no trust in the issuer.",
    steps: [
      {
        title: "Your wallet signs",
        body: "The employee signs a canonical JSON with CIP-30 signData. The signature is a data attestation: it cannot move funds.",
      },
      {
        title: "The protocol binds",
        body: "The passport is tied to the preprod stream script, the receipt NFT policy and the worker's payment key hash.",
      },
      {
        title: "Cardano recomputes",
        body: "The verifier reloads active streams and activity, rebuilds the metrics at the signed snapshot and compares them with the signed numbers.",
      },
    ],
    privacyTitle: "Privacy and limits",
    privacyBody:
      "Amounts, dates and addresses are public on Cardano. A passport does not reveal anything the chain does not already show; private mode only omits the per-stream detail and employer list from the JSON. The history is read from the last 100 script transactions, so a very active protocol should add an indexer.",
  },
  labels: {
    earned: "Earned",
    settled: "Settled",
    claimable: "Claimable",
    contracted: "Contracted",
    streams: "Streams",
    activeStreams: "Active",
    closedStreams: "Closed",
    employers: "Employers",
    days: "Days covered",
    avgMonthly: "Monthly average",
    firstPayroll: "First payroll",
    lastPayroll: "Last payroll",
    snapshot: "Snapshot",
    network: "Network",
    script: "Script",
    policy: "Receipt policy",
    worker: "Worker",
    status: "Status",
    active: "active",
    closed: "closed",
    receipt: "Receipt",
    total: "Total",
    sender: "Company",
    start: "Start",
    end: "End",
    withdrawn: "Withdrawn",
    sources: "Source transactions",
    explorer: "View on Cardanoscan",
    ada: "ADA",
    noStreams: "No streams for this wallet yet.",
  },
  worker: {
    title: "Payroll Passport",
    body: "Turn your on-chain payroll history into a signed proof of income that anyone can verify. The signature does not move funds.",
    refresh: "Refresh history",
    loading: "Reading the chain…",
    sign: "Sign passport",
    signing: "Waiting for the signature…",
    signed: "Passport signed.",
    signHint: "Your wallet signs data, not a transaction.",
    copy: "Copy JSON",
    copied: "Copied.",
    copyError: "Could not copy the passport.",
    download: "Download JSON",
    verify: "Open verifier",
    detail: "Stream detail",
    empty: "No payroll history for this wallet yet. Open or claim a stream first.",
    privacy:
      "Amounts, dates and addresses are public on Cardano. Share the passport only with whoever you choose.",
    error: "The passport could not be loaded.",
    snapshotAge: (minutes) =>
      minutes <= 0 ? "Fresh snapshot" : `Snapshot from ${minutes} min ago`,
    privateMode: "Private mode (totals only)",
    privateModeHint: "Omits the per-stream detail and the employer list from the JSON.",
  },
  verifier: {
    title: "Verify a passport",
    body: "Paste the signed JSON. The verifier checks the CIP-30 signature and recomputes the metrics from Cardano. It never connects your wallet.",
    placeholder: '{ "payload": { … }, "signature": { … } }',
    verify: "Verify passport",
    verifying: "Verifying…",
    clear: "Clear",
    invalid: "The passport could not be read.",
    signature: "CIP-30 signature",
    binding: "Caudal binding",
    chain: "On-chain recomputation",
    valid: "valid",
    invalidLabel: "invalid",
    match: "match",
    mismatch: "mismatch",
    unavailable: "unavailable",
    notChecked: "not checked",
    errorsTitle: "What failed",
    mismatchesTitle: "Metrics that do not match the chain",
    noChain: "The chain could not be read; the signature was still verified.",
    metrics: "Signed metrics",
    sources: "Source transactions",
    showRaw: "Show JSON",
    hideRaw: "Hide JSON",
    privacyNote:
      "A passport is an attestation, not an audit. The verifier accepts it only when the signature, the binding and the recomputation agree.",
    errorCodes: {
      signature_invalid: "The signature does not match the payload.",
      signature_error: "The signature could not be verified.",
      worker_address: "The address does not match the worker key hash.",
      network: "The passport belongs to another network.",
      script: "The stream script is not the one configured in this app.",
      policy: "The receipt policy does not match.",
    },
  },
};

const es: PassportCopy = {
  meta: {
    title: "Caudal · Pasaporte de ingresos",
    description:
      "Verifique una constancia de ingresos firmada a partir de streams de nómina en Cardano. Sin backend: se comprueban la firma y el historial on-chain.",
  },
  page: {
    eyebrow: "Prueba de ingresos",
    title: "Su historial de nómina, portable y verificable.",
    body: "Caudal convierte su nómina on-chain en un pasaporte firmado por su wallet. Un propietario, un prestamista u otro protocolo puede verificar la firma y recalcular los números desde Cardano, sin pedirle permiso a Caudal ni a la empresa.",
    back: "Volver al inicio",
    appCta: "Abrir la aplicación",
    howTitle: "Cómo funciona",
    howBody: "Tres capas, sin confiar en el emisor.",
    steps: [
      {
        title: "Firma la wallet",
        body: "El trabajador firma un JSON canónico con CIP-30 signData. Es una atestación de datos: no puede mover fondos.",
      },
      {
        title: "Se ata al protocolo",
        body: "El pasaporte queda vinculado al script de streams de preprod, a la policy del NFT de recibo y al pkh del trabajador.",
      },
      {
        title: "Cardano recalcula",
        body: "El verificador relee streams activas y actividad, reconstruye las métricas en la foto firmada y las compara con los números firmados.",
      },
    ],
    privacyTitle: "Privacidad y límites",
    privacyBody:
      "Los montos, las fechas y las direcciones son públicos en Cardano. El pasaporte no revela nada que la cadena no muestre ya; el modo privado solo omite el detalle por stream y la lista de empleadores del JSON. El historial se lee de las últimas 100 transacciones del script, así que un protocolo muy activo necesita un indexer.",
  },
  labels: {
    earned: "Devengado",
    settled: "Cobrado",
    claimable: "Disponible",
    contracted: "Contratado",
    streams: "Streams",
    activeStreams: "Activas",
    closedStreams: "Cerradas",
    employers: "Empleadores",
    days: "Días cubiertos",
    avgMonthly: "Promedio mensual",
    firstPayroll: "Primer pago",
    lastPayroll: "Último pago",
    snapshot: "Foto",
    network: "Red",
    script: "Script",
    policy: "Policy del recibo",
    worker: "Trabajador",
    status: "Estado",
    active: "activa",
    closed: "cerrada",
    receipt: "Recibo",
    total: "Total",
    sender: "Empresa",
    start: "Inicio",
    end: "Fin",
    withdrawn: "Cobrado",
    sources: "Transacciones fuente",
    explorer: "Ver en Cardanoscan",
    ada: "ADA",
    noStreams: "Todavía no hay streams para esta wallet.",
  },
  worker: {
    title: "Pasaporte de ingresos",
    body: "Convierta su historial de nómina on-chain en una constancia firmada que cualquiera puede verificar. La firma no mueve fondos.",
    refresh: "Actualizar historial",
    loading: "Leyendo la cadena…",
    sign: "Firmar pasaporte",
    signing: "Esperando la firma…",
    signed: "Pasaporte firmado.",
    signHint: "La wallet firma datos, no una transacción.",
    copy: "Copiar JSON",
    copied: "Copiado.",
    copyError: "No se pudo copiar el pasaporte.",
    download: "Descargar JSON",
    verify: "Abrir verificador",
    detail: "Detalle de streams",
    empty: "Todavía no hay historial de nómina para esta wallet. Abra o cobre una stream primero.",
    privacy:
      "Los montos, las fechas y las direcciones son públicos en Cardano. Comparta el pasaporte solo con quien usted elija.",
    error: "No se pudo cargar el pasaporte.",
    snapshotAge: (minutes) => (minutes <= 0 ? "Foto reciente" : `Foto de hace ${minutes} min`),
    privateMode: "Modo privado (solo totales)",
    privateModeHint: "Omite el detalle de streams y la lista de empleadores del JSON.",
  },
  verifier: {
    title: "Verificar un pasaporte",
    body: "Pegue el JSON firmado. El verificador comprueba la firma CIP-30 y recalcula las métricas desde Cardano. Nunca conecta su wallet.",
    placeholder: '{ "payload": { … }, "signature": { … } }',
    verify: "Verificar pasaporte",
    verifying: "Verificando…",
    clear: "Limpiar",
    invalid: "No se pudo leer el pasaporte.",
    signature: "Firma CIP-30",
    binding: "Vínculo con Caudal",
    chain: "Recomputación on-chain",
    valid: "válida",
    invalidLabel: "inválida",
    match: "coincide",
    mismatch: "difiere",
    unavailable: "no disponible",
    notChecked: "no comprobado",
    errorsTitle: "Qué falló",
    mismatchesTitle: "Métricas que no coinciden con la cadena",
    noChain: "No se pudo consultar la cadena; la firma se verificó igual.",
    metrics: "Métricas firmadas",
    sources: "Transacciones fuente",
    showRaw: "Ver JSON",
    hideRaw: "Ocultar JSON",
    privacyNote:
      "Un pasaporte es una atestación, no una auditoría. El verificador lo acepta solo cuando coinciden la firma, el vínculo y la recomputación.",
    errorCodes: {
      signature_invalid: "La firma no corresponde al contenido.",
      signature_error: "No se pudo verificar la firma.",
      worker_address: "La dirección no corresponde al pkh del trabajador.",
      network: "El pasaporte es de otra red.",
      script: "El script de streams no es el configurado en esta app.",
      policy: "La policy del NFT de recibo no coincide.",
    },
  },
};

export const passportCopy: Record<Locale, PassportCopy> = { en, es };
