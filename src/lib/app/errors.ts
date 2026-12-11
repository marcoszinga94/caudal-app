// Errores de Mesh, Koios y el ledger traducidos a mensajes accionables.
// Los textos que ya están escritos para el usuario se distinguen con
// UserFacingError y pasan sin cambios.

export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

type Rule = { when: RegExp; message: string };

const RULES: Rule[] = [
  {
    when: /invalid login credentials|invalid credentials|invalid_grant/i,
    message: "Email o contraseña incorrectos. Revisalos e intentá de nuevo.",
  },
  {
    when: /user already registered|already been registered|already registered|already exists/i,
    message: "Ese email ya tiene cuenta. Iniciá sesión con tu contraseña.",
  },
  {
    when: /password should be at least|password.*too short|weak password|password.*characters/i,
    message: "La contraseña de la cuenta es demasiado corta. Usá al menos 6 caracteres.",
  },
  {
    when: /new password should be different|same password|different from the old password/i,
    message: "La nueva contraseña tiene que ser distinta de la anterior.",
  },
  {
    when: /auth session missing|session.*missing|not authenticated/i,
    message: "Tu sesión expiró. Volvé a iniciar sesión.",
  },
  {
    when: /email not confirmed|email address not confirmed/i,
    message: "Confirmá tu email antes de entrar. Revisá tu casilla.",
  },
  {
    when: /signups? not allowed|signups? (are )?disabled|new users? not allowed/i,
    message: "El registro está deshabilitado. Pedile acceso al equipo.",
  },
  {
    when: /unable to validate email|invalid email|email.*invalid format|invalid format/i,
    message: "Ese email no parece válido. Revisalo e intentá de nuevo.",
  },
  {
    when: /email.*rate limit|rate limit.*email|too many emails|email.*too many/i,
    message: "Se enviaron demasiados emails. Esperá unos minutos y volvé a intentar.",
  },
  {
    when: /invalid login|email link is invalid|link.*expir|otp.*expir|token.*expir|invalid or has expired/i,
    message: "El link de acceso no es válido o expiró. Pedí uno nuevo.",
  },
  {
    when: /row-level security|permission denied|not authorized|jwt|refresh token/i,
    message: "Tu sesión expiró o no tenés permiso. Volvé a entrar.",
  },
  {
    when: /invalid api key|supabase.*url|missing.*supabase/i,
    message: "Falta configurar el vault en la nube. Avisale al equipo.",
  },
  {
    when: /err_network|network error|failed to fetch|fetch failed|load failed/i,
    message: "No pudimos conectarnos a la red. Revisá tu conexión e intentá de nuevo.",
  },
  {
    when: /429|rate limit|too many requests|temporarily unavailable/i,
    message: "El servicio de la red está saturado. Esperá unos segundos y volvé a intentar.",
  },
  {
    when: /403|unauthorized|forbidden|api key/i,
    message: "El servicio de la red rechazó la consulta. Probá de nuevo más tarde.",
  },
  {
    when: /less than .*it needs|min ?utxo|minimum ada|below the minimum|output too small/i,
    message: "El monto es muy chico para esa operación. Esperá a que se devengue un poco más.",
  },
  {
    when: /script evaluation failed|spent budget|evaluat\w* script|evaluation failed|script\w* failed/i,
    message:
      "El contrato rechazó la operación. Si estás cobrando, esperá un poco más y volvé a intentar.",
  },
  {
    when: /ledger refused|badinputs|value ?not ?conserved|missing \w* ?witness|outsidevalidity|utxo.*spent|transaction (rejected|refused)/i,
    message: "La red no aceptó la transacción. Recargá la página y volvé a intentar.",
  },
  {
    when: /insufficient|not enough|balance|funds/i,
    message: "La wallet no tiene tADA suficiente en Preprod para pagar el fee y el colateral.",
  },
  {
    when: /collateral/i,
    message: "Necesitás al menos 5 ADA libres en la wallet como colateral.",
  },
  {
    when: /no utxos?|utxo.*not found|wallet.*no.*utxo|empty wallet/i,
    message:
      "La wallet no tiene tADA en Preprod. Mandale al menos 10 tADA para el colateral y el fee.",
  },
  {
    when: /declined|cancell?ed by|user reject|user cancel|request was rejected/i,
    message: "Cancelaste la firma en la wallet.",
  },
  {
    when: /timeout|timed out|time out/i,
    message: "La red tardó demasiado en responder. Intentá de nuevo.",
  },
  {
    when: /public_|falta configur|not configured|missing config/i,
    message: "Falta configurar la app. Avisale al equipo.",
  },
  {
    when: /no wallet|wallet.*not found|cardano.*not|wallet is not/i,
    message: "No encontramos la wallet. Abrí Lace o Eternl en Preprod y recargá la página.",
  },
];

const FALLBACK = "No pudimos completar la operación. Intentá de nuevo en unos segundos.";

export function friendlyError(error: unknown): string {
  if (error instanceof UserFacingError) return error.message;

  const raw = error instanceof Error ? error.message : String(error);
  if (import.meta.env.DEV) console.error("[caudal]", error);

  for (const rule of RULES) {
    if (rule.when.test(raw)) return rule.message;
  }

  return FALLBACK;
}
