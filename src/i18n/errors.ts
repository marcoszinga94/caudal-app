// Mensajes de error localizados. Las claves viven acá y las usan tanto los
// errores de usuario (UserFacingError) como las reglas que traducen errores de
// Mesh, Koios y el ledger.

import type { Locale } from "./index";

const en = {
  invalidCredentials: "Incorrect email or password. Check them and try again.",
  emailExists: "That email already has an account. Sign in with your password.",
  passwordTooShort: "The account password is too short. Use at least {min} characters.",
  passwordUnchanged: "The new password must be different from the previous one.",
  sessionMissing: "Your session expired. Sign in again.",
  emailNotConfirmed: "Confirm your email before signing in. Check your inbox.",
  signupsDisabled: "Registration is disabled. Ask the team for access.",
  invalidEmail: "That email does not look valid. Check it and try again.",
  emailRateLimit: "Too many emails were sent. Wait a few minutes and try again.",
  emailRecipientNotAllowed:
    "With the test sender you can only send to your own Resend email. Verify a domain or use another recipient.",
  emailAuthFailed:
    "The email server rejected the SMTP credentials. Check the Resend API key and SMTP settings.",
  emailSenderRejected:
    "The sender address is not verified. Verify the domain or use the test sender.",
  emailSendFailed: "We could not send the email. The team needs to check the SMTP configuration.",
  linkExpired: "The access link is invalid or has expired. Request a new one.",
  sessionExpired: "Your session expired or you do not have permission. Sign in again.",
  cloudMissing: "The cloud vault is not configured. Notify the team.",
  network: "We could not reach the network. Check your connection and try again.",
  rateLimited: "The network service is busy. Wait a few seconds and try again.",
  forbidden: "The network service rejected the request. Try again later.",
  amountBelowMinimum:
    "The amount is too low for this operation. Wait until a little more has accrued.",
  contractRejected:
    "The contract rejected the operation. If you are claiming, wait a little longer and try again.",
  transactionRefused: "The network did not accept the transaction. Reload the page and try again.",
  insufficientFunds:
    "The wallet does not have enough tADA on Preprod to pay the fee and collateral.",
  collateralLow: "You need at least 5 ADA free in the wallet as collateral.",
  emptyWallet: "The wallet has no tADA on Preprod. Send at least 10 tADA for collateral and fees.",
  signatureCancelled: "You cancelled the signature in the wallet.",
  timeout: "The network took too long to respond. Try again.",
  configMissing: "The app is missing configuration. Notify the team.",
  walletMissing:
    "We could not find the wallet. Open Lace or Eternl on Preprod and reload the page.",
  accountNoAddress: "The account does not expose a payment address.",
  walletMainnet: "The wallet is on mainnet. Switch it to Preprod and try again.",
  walletWrongNetwork: "The wallet is on another network. Switch it to {network} and try again.",
  localAccountsMainnet: "Test accounts are only available on Preprod.",
  seedTooShort: "The seed phrase must have at least 12 words.",
  seedInvalid: "The seed phrase for that account is not valid.",
  vaultPassphraseShort: "The vault password must be at least {min} characters.",
  vaultPasswordWrong: "The vault password is incorrect.",
  streamAmountRange: "The stream amount is out of range.",
  streamDurationRange: "The stream duration is out of range.",
  recipientInvalid: "The employee address is not valid.",
  recipientInvalidHint:
    "The address is not valid. Copy it from the employee's wallet; it must start with addr_test1.",
  streamNotOnChain: "This stream does not come from the chain.",
  streamNoReceipt: "This stream does not have the receipt NFT.",
  nothingAccrued: "Nothing has accrued to claim yet.",
  payoutBelowMin:
    "Less than the minimum ADA remains to continue the stream. It is better to claim a little before it ends.",
  payoutNotEnough: "Not enough has accrued yet: the payment must exceed the 1.50 ADA minimum.",
  streamNotFinished: "The stream has not finished yet. Wait until the end to close it.",
  walletSeedNeeded: "You need at least one ADA UTxO in the wallet to create the stream.",
  walletCollateralNeeded:
    "The wallet needs at least ~8 tADA to separate collateral from the fee. Send tADA and try again.",
  walletNotReady: "We could not prepare the wallet yet. Wait a few seconds and try again.",
  settingsMissing:
    "I could not find the Settings UTxO on {network}. Run `just -f off-chain/Justfile settings-init` first.",
  blueprintMissing:
    "No embedded blueprint. Build on-chain (just build-on-chain) and restart the frontend.",
  unknown: "We could not complete the operation. Try again in a few seconds.",
} as const;

export type ErrorKey = keyof typeof en;

const es: Record<ErrorKey, string> = {
  invalidCredentials: "Email o contraseña incorrectos. Revíselos e intente de nuevo.",
  emailExists: "Ese email ya tiene una cuenta. Inicie sesión con su contraseña.",
  passwordTooShort:
    "La contraseña de la cuenta es demasiado corta. Utilice al menos {min} caracteres.",
  passwordUnchanged: "La nueva contraseña debe ser distinta de la anterior.",
  sessionMissing: "Su sesión expiró. Vuelva a iniciar sesión.",
  emailNotConfirmed: "Confirme su email antes de ingresar. Revise su casilla.",
  signupsDisabled: "El registro está deshabilitado. Solicite acceso al equipo.",
  invalidEmail: "Ese email no parece válido. Revíselo e intente de nuevo.",
  emailRateLimit: "Se enviaron demasiados emails. Espere unos minutos e intente de nuevo.",
  emailRecipientNotAllowed:
    "Con el remitente de prueba solo puede enviar a su propio email de Resend. Verifique un dominio o use otro destinatario.",
  emailAuthFailed:
    "El servidor de email rechazó las credenciales SMTP. Revise la API key de Resend y la configuración SMTP.",
  emailSenderRejected:
    "El remitente no está verificado. Verifique el dominio o use el remitente de prueba.",
  emailSendFailed: "No pudimos enviar el email. El equipo tiene que revisar la configuración SMTP.",
  linkExpired: "El enlace de acceso no es válido o expiró. Solicite uno nuevo.",
  sessionExpired: "Su sesión expiró o no tiene permiso. Vuelva a ingresar.",
  cloudMissing: "Falta configurar el vault en la nube. Avise al equipo.",
  network: "No pudimos conectarnos a la red. Revise su conexión e intente de nuevo.",
  rateLimited: "El servicio de la red está saturado. Espere unos segundos e intente de nuevo.",
  forbidden: "El servicio de la red rechazó la consulta. Intente de nuevo más tarde.",
  amountBelowMinimum:
    "El monto es demasiado bajo para esa operación. Espere a que se devengue un poco más.",
  contractRejected:
    "El contrato rechazó la operación. Si está cobrando, espere un poco más e intente de nuevo.",
  transactionRefused: "La red no aceptó la transacción. Recargue la página e intente de nuevo.",
  insufficientFunds:
    "La wallet no tiene tADA suficiente en Preprod para pagar la comisión y el colateral.",
  collateralLow: "Necesita al menos 5 ADA libres en la wallet como colateral.",
  emptyWallet:
    "La wallet no tiene tADA en Preprod. Envíele al menos 10 tADA para el colateral y la comisión.",
  signatureCancelled: "Canceló la firma en la wallet.",
  timeout: "La red tardó demasiado en responder. Intente de nuevo.",
  configMissing: "Falta configurar la aplicación. Avise al equipo.",
  walletMissing: "No se encontró la wallet. Abra Lace o Eternl en Preprod y recargue la página.",
  accountNoAddress: "La cuenta no expone una dirección de pago.",
  walletMainnet: "La wallet está en mainnet. Cámbiela a Preprod e intente de nuevo.",
  walletWrongNetwork: "La wallet está en otra red. Cámbiela a {network} e intente de nuevo.",
  localAccountsMainnet: "Las cuentas de prueba solo están disponibles en Preprod.",
  seedTooShort: "La frase semilla debe tener al menos 12 palabras.",
  seedInvalid: "La frase semilla de esa cuenta no es válida.",
  vaultPassphraseShort: "La contraseña del vault debe tener al menos {min} caracteres.",
  vaultPasswordWrong: "La contraseña del vault no es correcta.",
  streamAmountRange: "El monto del stream está fuera de rango.",
  streamDurationRange: "La duración del stream está fuera de rango.",
  recipientInvalid: "La dirección del trabajador no es válida.",
  recipientInvalidHint:
    "La dirección no es válida. Cópiela de la wallet del trabajador; debe comenzar con addr_test1.",
  streamNotOnChain: "Este stream no proviene de la cadena.",
  streamNoReceipt: "Este stream no tiene el recibo NFT.",
  nothingAccrued: "Todavía no hay nada devengado para cobrar.",
  payoutBelowMin:
    "Queda menos del mínimo de ADA para continuar el stream. Conviene cobrar un poco antes de que termine.",
  payoutNotEnough:
    "Todavía no hay suficiente devengado: el pago debe superar el mínimo de 1,50 ADA.",
  streamNotFinished: "La stream todavía no terminó. Espere al final para cerrarla.",
  walletSeedNeeded: "Necesita al menos un UTxO de ADA en la wallet para crear la stream.",
  walletCollateralNeeded:
    "La wallet necesita al menos ~8 tADA para separar el colateral de la comisión. Envíe tADA e intente de nuevo.",
  walletNotReady: "No pudimos preparar la wallet todavía. Espere unos segundos e intente de nuevo.",
  settingsMissing:
    "No se encontró el UTxO de Settings en {network}. Ejecute `just -f off-chain/Justfile settings-init` primero.",
  blueprintMissing:
    "No hay blueprint embebido. Compile on-chain (just build-on-chain) y reinicie el frontend.",
  unknown: "No pudimos completar la operación. Intente de nuevo en unos segundos.",
};

export const errorMessages: Record<Locale, Record<ErrorKey, string>> = { en, es };

/** Reemplaza `{name}` por los parámetros del mensaje. */
export function formatMessage(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = params[key];
    return value === undefined ? match : String(value);
  });
}
