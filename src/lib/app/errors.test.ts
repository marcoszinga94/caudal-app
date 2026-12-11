import { afterEach, describe, expect, it, vi } from "vitest";

import { friendlyError, UserFacingError } from "./errors";

const silence = () => vi.spyOn(console, "error").mockImplementation(() => {});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("friendlyError", () => {
  const cases: Array<[string, string]> = [
    ["Network Error", "No pudimos conectarnos a la red. Revisá tu conexión e intentá de nuevo."],
    ["ERR_NETWORK", "No pudimos conectarnos a la red. Revisá tu conexión e intentá de nuevo."],
    ["Response status 429", "El servicio de la red está saturado. Esperá unos segundos y volvé a intentar."],
    ["Response status 403", "El servicio de la red rechazó la consulta. Probá de nuevo más tarde."],
    [
      'output "pay": the output holds 170647 lovelace, less than the 969750 it needs',
      "El monto es muy chico para esa operación. Esperá a que se devengue un poco más.",
    ],
    [
      "spend \"stream\": script evaluation failed: Spend[1] failed: Error evaluated script",
      "El contrato rechazó la operación. Si estás cobrando, esperá un poco más y volvé a intentar.",
    ],
    [
      "the ledger refused the transaction, and no delivery of it by this object may have gone through",
      "La red no aceptó la transacción. Recargá la página y volvé a intentar.",
    ],
    [
      "Insufficient funds for transaction",
      "La wallet no tiene tADA suficiente en Preprod para pagar el fee y el colateral.",
    ],
    [
      "No UTxOs found in wallet",
      "La wallet no tiene tADA en Preprod. Mandale al menos 10 tADA para el colateral y el fee.",
    ],
    ["not enough collateral", "La wallet no tiene tADA suficiente en Preprod para pagar el fee y el colateral."],
    [
      "email rate limit exceeded",
      "Se enviaron demasiados emails. Esperá unos minutos y volvé a intentar.",
    ],
    [
      "Invalid login credentials",
      "Email o contraseña incorrectos. Revisalos e intentá de nuevo.",
    ],
    [
      "User already registered",
      "Ese email ya tiene cuenta. Iniciá sesión con tu contraseña.",
    ],
    [
      "Password should be at least 6 characters",
      "La contraseña de la cuenta es demasiado corta. Usá al menos 6 caracteres.",
    ],
    [
      "New password should be different from the old password.",
      "La nueva contraseña tiene que ser distinta de la anterior.",
    ],
    [
      "Auth session missing!",
      "Tu sesión expiró. Volvé a iniciar sesión.",
    ],
    [
      "Email not confirmed",
      "Confirmá tu email antes de entrar. Revisá tu casilla.",
    ],
    [
      "Unable to validate email address: invalid format",
      "Ese email no parece válido. Revisalo e intentá de nuevo.",
    ],
    [
      "Email link is invalid or has expired",
      "El link de acceso no es válido o expiró. Pedí uno nuevo.",
    ],
    [
      "new row violates row-level security policy",
      "Tu sesión expiró o no tenés permiso. Volvé a entrar.",
    ],
    ["Falta PUBLIC_SETTINGS_POLICY_ID en .env", "Falta configurar la app. Avisale al equipo."],
    ["User rejected the request", "Cancelaste la firma en la wallet."],
    ["timeout after 30s", "La red tardó demasiado en responder. Intentá de nuevo."],
    ["no wallet detected", "No encontramos la wallet. Abrí Lace o Eternl en Preprod y recargá la página."],
  ];

  it.each(cases)("traduce %s", (raw, expected) => {
    silence();
    expect(friendlyError(new Error(raw))).toBe(expected);
  });

  it("respeta los errores que ya son para el usuario", () => {
    const error = new UserFacingError("Todavía no hay nada devengado para cobrar.");
    expect(friendlyError(error)).toBe("Todavía no hay nada devengado para cobrar.");
  });

  it("usa un mensaje genérico para lo desconocido", () => {
    silence();
    expect(friendlyError(new Error("boom"))).toBe(
      "No pudimos completar la operación. Intentá de nuevo en unos segundos.",
    );
  });
});
