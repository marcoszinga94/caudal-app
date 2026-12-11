// Errores de Mesh, Koios y el ledger traducidos a mensajes accionables.
// Los textos que ya están escritos para el usuario se identifican con una
// clave de UserFacingError y se localizan al mostrarse.

import type { Locale } from "../../i18n";
import { defaultLocale } from "../../i18n";
import { errorMessages, formatMessage, type ErrorKey } from "../../i18n/errors";

type ErrorParams = Record<string, string | number>;

export class UserFacingError extends Error {
  readonly key: ErrorKey;
  readonly params?: ErrorParams;

  constructor(key: ErrorKey, params?: ErrorParams) {
    super(key);
    this.name = "UserFacingError";
    this.key = key;
    this.params = params;
  }
}

type Rule = { when: RegExp; key: ErrorKey; params?: ErrorParams };

const RULES: Rule[] = [
  {
    when: /invalid login credentials|invalid credentials|invalid_grant/i,
    key: "invalidCredentials",
  },
  {
    when: /user already registered|already been registered|already registered|already exists/i,
    key: "emailExists",
  },
  {
    when: /password should be at least|password.*too short|weak password|password.*characters/i,
    key: "passwordTooShort",
    params: { min: 6 },
  },
  {
    when: /new password should be different|same password|different from the old password/i,
    key: "passwordUnchanged",
  },
  { when: /auth session missing|session.*missing|not authenticated/i, key: "sessionMissing" },
  { when: /email not confirmed|email address not confirmed/i, key: "emailNotConfirmed" },
  {
    when: /signups? not allowed|signups? (are )?disabled|new users? not allowed/i,
    key: "signupsDisabled",
  },
  {
    when: /unable to validate email|invalid email|email.*invalid format|invalid format/i,
    key: "invalidEmail",
  },
  {
    when: /email.*rate limit|rate limit.*email|too many emails|email.*too many/i,
    key: "emailRateLimit",
  },
  {
    when: /only send testing emails|testing emails|own email address|not authorized.*recipient|recipient.*not authorized/i,
    key: "emailRecipientNotAllowed",
  },
  {
    when: /535|authentication failed|invalid login|smtp.*auth|auth.*smtp|invalid.*credentials.*smtp/i,
    key: "emailAuthFailed",
  },
  {
    when: /550|sender.*not verified|not verified.*sender|from address|domain.*not verified|not verified.*domain/i,
    key: "emailSenderRejected",
  },
  {
    when: /error sending.*email|failed to send.*email|smtp|mailer|email provider/i,
    key: "emailSendFailed",
  },
  {
    when: /invalid login|email link is invalid|link.*expir|otp.*expir|token.*expir|invalid or has expired/i,
    key: "linkExpired",
  },
  {
    when: /row-level security|permission denied|not authorized|jwt|refresh token/i,
    key: "sessionExpired",
  },
  { when: /invalid api key|supabase.*url|missing.*supabase/i, key: "cloudMissing" },
  { when: /err_network|network error|failed to fetch|fetch failed|load failed/i, key: "network" },
  { when: /429|rate limit|too many requests|temporarily unavailable/i, key: "rateLimited" },
  { when: /403|unauthorized|forbidden|api key/i, key: "forbidden" },
  {
    when: /less than .*it needs|min ?utxo|minimum ada|below the minimum|output too small/i,
    key: "amountBelowMinimum",
  },
  {
    when: /script evaluation failed|spent budget|evaluat\w* script|evaluation failed|script\w* failed/i,
    key: "contractRejected",
  },
  {
    when: /ledger refused|badinputs|value ?not ?conserved|missing \w* ?witness|outsidevalidity|utxo.*spent|transaction (rejected|refused)/i,
    key: "transactionRefused",
  },
  { when: /insufficient|not enough|balance|funds/i, key: "insufficientFunds" },
  { when: /collateral/i, key: "collateralLow" },
  { when: /no utxos?|utxo.*not found|wallet.*no.*utxo|empty wallet/i, key: "emptyWallet" },
  {
    when: /declined|cancell?ed by|user reject|user cancel|request was rejected/i,
    key: "signatureCancelled",
  },
  { when: /timeout|timed out|time out/i, key: "timeout" },
  { when: /public_|falta configur|not configured|missing config/i, key: "configMissing" },
  { when: /no wallet|wallet.*not found|cardano.*not|wallet is not/i, key: "walletMissing" },
];

export function friendlyError(error: unknown, locale: Locale = defaultLocale): string {
  const messages = errorMessages[locale];

  if (error instanceof UserFacingError) {
    return formatMessage(messages[error.key], error.params);
  }

  const raw = error instanceof Error ? error.message : String(error);
  if (import.meta.env.DEV) console.error("[caudal]", error);

  for (const rule of RULES) {
    if (rule.when.test(raw)) return formatMessage(messages[rule.key], rule.params);
  }

  return messages.unknown;
}
