import type { Locale } from "./index";

export interface LandingCopy {
  meta: { title: string; description: string };
  nav: {
    main: string;
    menu: string;
    how: string;
    security: string;
    income: string;
    faq: string;
    docs: string;
    openApp: string;
    openAppShort: string;
    openMenu: string;
    closeMenu: string;
    language: string;
  };
  hero: {
    title: string;
    body: string;
    primary: string;
    secondary: string;
    secondaryHint: string;
  };
  stats: {
    feeLabel: string;
    feeValue: string;
    feeNote: string;
    accrualLabel: string;
    accrualValue: string;
    networkLabel: string;
    networkValue: string;
  };
  tagline: string;
  how: {
    title: string;
    body: string;
    steps: Array<{ title: string; body: string }>;
  };
  security: {
    title: string;
    body: string;
    items: Array<{ title: string; body: string }>;
  };
  income: {
    eyebrow: string;
    title: string;
    body: string;
    steps: Array<{ title: string; body: string }>;
    cta: string;
    note: string;
  };
  faq: {
    title: string;
    items: Array<{ question: string; answer: string }>;
  };
  cta: { title: string; body: string; button: string };
  footer: { note: string; docs: string };
  preview: {
    title: string;
    id: string;
    badge: string;
    completed: string;
    available: string;
    testBadge: string;
    total: (formattedTotal: string, remainingDays: number) => string;
    withdrawn: string;
    withdrawnValue: string;
    claim: string;
    progressLabel: string;
  };
}

const en: LandingCopy = {
  meta: {
    title: "Caudal · your salary unlocks second by second",
    description:
      "Per-second payments on Cardano: the company locks the amount, the employee claims whenever they choose, and the rest keeps streaming.",
  },
  nav: {
    main: "Main",
    menu: "Menu",
    how: "How it works",
    security: "Security",
    income: "Income",
    faq: "FAQ",
    docs: "Docs",
    openApp: "Open the app",
    openAppShort: "Open",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    language: "Language",
  },
  hero: {
    title: "Your salary unlocks second by second.",
    body: "The company deposits the full amount once and the money releases automatically. The employee signs in, checks the available balance, and claims whenever they choose. If the contract ends early, they keep what has accrued and the rest returns to the company.",
    primary: "Open the app",
    secondary: "View documentation",
    secondaryHint: "opens in a new tab",
  },
  stats: {
    feeLabel: "Opening fee",
    feeValue: "0.75%",
    feeNote: "No fee on streams under 200 ADA",
    accrualLabel: "Accrual",
    accrualValue: "per second",
    networkLabel: "Network",
    networkValue: "Cardano Preprod",
  },
  tagline: "Money does not wait for payday: it unlocks while you work, second by second.",
  how: {
    title: "Three steps, no spreadsheets",
    body: "The protocol does not hold the money in an account: it leaves it in a contract that only pays what time has already earned.",
    steps: [
      {
        title: "The company starts the stream",
        body: "A transaction mints a receipt NFT tied to a one-shot seed and locks the amount in the payment script. From that moment, the money is no longer in anyone's wallet.",
      },
      {
        title: "The balance accrues automatically",
        body: "The contract calculates the amount owed per second. No signature is required for it to advance: time does the work.",
      },
      {
        title: "The employee claims when they choose",
        body: "They withdraw the available balance and the stream keeps running with the rest. If the company cancels, they keep what has accrued and the remainder returns.",
      },
    ],
  },
  security: {
    title: "What the contract must guarantee",
    body: "These are the invariants tested on the Aiken side. The app consumes those validators; the tests are the guarantee, not the interface.",
    items: [
      {
        title: "It never overpays",
        body: "Only what has accrued up to the start of the transaction's validity can be withdrawn. The contract does not rely on the local clock.",
      },
      {
        title: "It never pays twice",
        body: "Every claim updates the stream state. The validator requires that the withdrawn amount can only increase and that the rest stays locked.",
      },
      {
        title: "The pause stops new streams",
        body: "The mint policy reads the Settings NFT: while the protocol is paused, no new stream opens. Claims and final closures keep working.",
      },
    ],
  },
  income: {
    eyebrow: "Proof of income",
    title: "Your payroll history, portable.",
    body: "A landlord, a lender or another protocol can verify your on-chain payroll without calling your employer or trusting Caudal. The employee signs a CIP-30 attestation and the verifier recomputes the numbers from Cardano.",
    steps: [
      {
        title: "The employee signs",
        body: "The wallet signs a canonical JSON with signData. It is a data signature: it cannot move funds or open streams.",
      },
      {
        title: "The protocol binds the data",
        body: "The passport points to the preprod script, the receipt NFT policy and the worker's key hash, so it cannot be reused in another deployment.",
      },
      {
        title: "Anyone recomputes it",
        body: "The public verifier reloads the streams and activity at the signed snapshot. If a number was edited, the signature fails; if it was inflated, the chain does not match.",
      },
    ],
    cta: "Open the verifier",
    note: "Amounts and addresses are already public on Cardano. The passport only packages them with a signature; private mode omits the per-stream detail.",
  },
  faq: {
    title: "Questions you will hear",
    items: [
      {
        question: "What happens if the company cancels the stream?",
        answer:
          "The employee claims what has accrued up to that second and the rest returns to the company. No funds are stuck and there is no waiting period.",
      },
      {
        question: "Can the same amount be claimed twice?",
        answer:
          "No. Every claim rewrites the stream state with what has already been withdrawn, and the contract rejects any transaction that does not respect that balance.",
      },
      {
        question: "What happens if the protocol is paused?",
        answer:
          "The pause only blocks new streams. Claims keep working, and the employee can close the stream and withdraw everything once it ends.",
      },
      {
        question: "Is this already running on Cardano?",
        answer:
          "Yes: the app runs against Preprod. The validators are compiled into the repository blueprint and the Settings instance is deployed once per network.",
      },
      {
        question: "Is payroll private?",
        answer:
          "No. Amounts, dates and wallet addresses are public on Cardano. Caudal does not provide payroll privacy; local aliases do not hide on-chain links.",
      },
    ],
  },
  cta: {
    title: "Connect your wallet and open your first stream",
    body: "The app runs on Cardano Preprod: real streams, signed by your wallet. The admin reads the protocol pause state and the company can cancel at any time.",
    button: "Open the app",
  },
  footer: { note: "Cardano DevX Hackathon · Preprod", docs: "Documentation" },
  preview: {
    title: "Monthly stream",
    id: "#2481 · employer 0x7c4",
    badge: "accruing",
    completed: "completed",
    available: "Available now",
    testBadge: "Preprod · tADA test funds · no real value",
    total: (formattedTotal, remainingDays) =>
      `of ${formattedTotal} ADA · ends in ${remainingDays} days`,
    withdrawn: "Claimed",
    withdrawnValue: "0.0000 ADA",
    claim: "Claim",
    progressLabel: "Stream progress: eleven of thirty days",
  },
};

const es: LandingCopy = {
  meta: {
    title: "Caudal · el sueldo se libera segundo a segundo",
    description:
      "Pagos por segundo sobre Cardano: la empresa bloquea el monto, el trabajador cobra cuando lo decide y el resto continúa.",
  },
  nav: {
    main: "Principal",
    menu: "Menú",
    how: "Cómo funciona",
    security: "Seguridad",
    income: "Ingresos",
    faq: "Preguntas",
    docs: "Docs",
    openApp: "Abrir la aplicación",
    openAppShort: "Abrir",
    openMenu: "Abrir menú",
    closeMenu: "Cerrar menú",
    language: "Idioma",
  },
  hero: {
    title: "El sueldo se libera segundo a segundo.",
    body: "La empresa deposita el monto una sola vez y el dinero se libera de forma automática. El trabajador ingresa, consulta el saldo disponible y cobra cuando lo decide. Si el contrato finaliza antes de tiempo, cobra lo devengado y el resto regresa a la empresa.",
    primary: "Abrir la aplicación",
    secondary: "Ver documentación",
    secondaryHint: "se abre en una pestaña nueva",
  },
  stats: {
    feeLabel: "Comisión al abrir",
    feeValue: "0,75 %",
    feeNote: "Sin cargo en streams de menos de 200 ADA",
    accrualLabel: "Se devenga",
    accrualValue: "por segundo",
    networkLabel: "Red",
    networkValue: "Cardano Preprod",
  },
  tagline: "El dinero no espera al día 30: se libera mientras usted trabaja, segundo a segundo.",
  how: {
    title: "Tres pasos, sin planillas",
    body: "El protocolo no guarda el dinero en una cuenta: lo deja en un contrato que solo paga lo que el tiempo ya justificó.",
    steps: [
      {
        title: "La empresa inicia el stream",
        body: "Una transacción acuña un NFT de recibo atado a un UTxO semilla y bloquea el monto en el script de pago. Desde ese momento, el dinero ya no está en la wallet de ninguna de las partes.",
      },
      {
        title: "El saldo se devenga automáticamente",
        body: "El contrato calcula el monto correspondiente por segundo. No se requiere ninguna firma para que avance: el tiempo hace el trabajo.",
      },
      {
        title: "El trabajador cobra cuando lo decide",
        body: "Retira el saldo disponible y el stream continúa con el resto. Si la empresa cancela, cobra lo devengado y el excedente regresa.",
      },
    ],
  },
  security: {
    title: "Qué debe garantizar el contrato",
    body: "Estas son las invariantes que se prueban del lado de Aiken. La aplicación consume esos validadores; los tests son la garantía, no la interfaz.",
    items: [
      {
        title: "Nunca paga de más",
        body: "Solo se puede retirar lo devengado hasta el inicio de la validez de la transacción. El contrato no depende del reloj local.",
      },
      {
        title: "No paga dos veces",
        body: "Cada cobro actualiza el estado del stream. El validador exige que lo retirado solo pueda aumentar y que el resto permanezca bloqueado.",
      },
      {
        title: "La pausa frena aperturas",
        body: "La policy de acuñación lee el NFT de Settings: con el protocolo pausado no se abre ningún stream nuevo. Los cobros y cierres siguen funcionando.",
      },
    ],
  },
  income: {
    eyebrow: "Prueba de ingresos",
    title: "Su historial de nómina, portable.",
    body: "Un propietario, un prestamista u otro protocolo puede verificar su nómina on-chain sin llamar a la empresa ni confiar en Caudal. El trabajador firma una atestación CIP-30 y el verificador recalcula los números desde Cardano.",
    steps: [
      {
        title: "Firma el trabajador",
        body: "La wallet firma un JSON canónico con signData. Es una firma de datos: no puede mover fondos ni abrir streams.",
      },
      {
        title: "El protocolo ata los datos",
        body: "El pasaporte apunta al script de preprod, a la policy del NFT de recibo y al pkh del trabajador, así que no se puede reutilizar en otro deployment.",
      },
      {
        title: "Cualquiera lo recalcula",
        body: "El verificador público relee streams y actividad en la foto firmada. Si un número fue editado, falla la firma; si fue inflado, la cadena no coincide.",
      },
    ],
    cta: "Abrir el verificador",
    note: "Los montos y las direcciones ya son públicos en Cardano. El pasaporte solo los empaqueta con una firma; el modo privado omite el detalle por stream.",
  },
  faq: {
    title: "Preguntas frecuentes",
    items: [
      {
        question: "¿Qué sucede si la empresa cancela el stream?",
        answer:
          "El trabajador cobra lo devengado hasta ese segundo y el resto regresa a la empresa. No hay fondos bloqueados ni períodos de espera.",
      },
      {
        question: "¿Se puede cobrar dos veces el mismo monto?",
        answer:
          "No. Cada cobro reescribe el estado del stream con lo ya retirado y el contrato rechaza cualquier transacción que no respete ese saldo.",
      },
      {
        question: "¿Qué sucede si el protocolo se pausa?",
        answer:
          "La pausa solo bloquea streams nuevas. Los cobros siguen funcionando y, al terminar, el trabajador puede cerrar y retirar todo.",
      },
      {
        question: "¿Esto ya está en funcionamiento en Cardano?",
        answer:
          "Sí: la aplicación opera contra Preprod. Los validadores están compilados en el blueprint del repositorio y la instancia de Settings se despliega una vez por red.",
      },
      {
        question: "¿La nómina es privada?",
        answer:
          "No. Los montos, las fechas y las direcciones son públicos en Cardano. Caudal no ofrece privacidad de nómina; los alias locales no ocultan los vínculos on-chain.",
      },
    ],
  },
  cta: {
    title: "Conecte su wallet y abra el primer stream",
    body: "La aplicación opera en Cardano Preprod: streams reales, firmados con su wallet. El administrador consulta la pausa del protocolo y la empresa puede cancelar en cualquier momento.",
    button: "Abrir la aplicación",
  },
  footer: { note: "Cardano DevX Hackathon · Preprod", docs: "Documentación" },
  preview: {
    title: "Stream mensual",
    id: "#2481 · empresa 0x7c4",
    badge: "devengando",
    completed: "completado",
    available: "Disponible ahora",
    testBadge: "Preprod · tADA de prueba · sin valor real",
    total: (formattedTotal, remainingDays) =>
      `de ${formattedTotal} ADA · termina en ${remainingDays} días`,
    withdrawn: "Cobrado",
    withdrawnValue: "0,0000 ADA",
    claim: "Cobrar",
    progressLabel: "Progreso del stream: once de treinta días",
  },
};

export const landingCopy: Record<Locale, LandingCopy> = { en, es };
