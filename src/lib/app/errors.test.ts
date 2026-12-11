import { afterEach, describe, expect, it, vi } from "vitest";

import { friendlyError, UserFacingError } from "./errors";

const silence = () => vi.spyOn(console, "error").mockImplementation(() => {});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("friendlyError", () => {
  const cases: Array<[string, string]> = [
    ["Network Error", "We could not reach the network. Check your connection and try again."],
    ["ERR_NETWORK", "We could not reach the network. Check your connection and try again."],
    ["Response status 429", "The network service is busy. Wait a few seconds and try again."],
    ["Response status 403", "The network service rejected the request. Try again later."],
    [
      'output "pay": the output holds 170647 lovelace, less than the 969750 it needs',
      "The amount is too low for this operation. Wait until a little more has accrued.",
    ],
    [
      'spend "stream": script evaluation failed: Spend[1] failed: Error evaluated script',
      "The contract rejected the operation. If you are claiming, wait a little longer and try again.",
    ],
    [
      "the ledger refused the transaction, and no delivery of it by this object may have gone through",
      "The network did not accept the transaction. Reload the page and try again.",
    ],
    [
      "Insufficient funds for transaction",
      "The wallet does not have enough tADA on Preprod to pay the fee and collateral.",
    ],
    [
      "No UTxOs found in wallet",
      "The wallet has no tADA on Preprod. Send at least 10 tADA for collateral and fees.",
    ],
    [
      "not enough collateral",
      "The wallet does not have enough tADA on Preprod to pay the fee and collateral.",
    ],
    ["email rate limit exceeded", "Too many emails were sent. Wait a few minutes and try again."],
    [
      "You can only send testing emails to your own email address",
      "With the test sender you can only send to your own Resend email. Verify a domain or use another recipient.",
    ],
    [
      "Error sending recovery email: 535 Authentication failed",
      "The email server rejected the SMTP credentials. Check the Resend API key and SMTP settings.",
    ],
    [
      "Error sending recovery email: 550 Sender address is not verified",
      "The sender address is not verified. Verify the domain or use the test sender.",
    ],
    [
      "Error sending recovery email",
      "We could not send the email. The team needs to check the SMTP configuration.",
    ],
    ["Invalid login credentials", "Incorrect email or password. Check them and try again."],
    ["User already registered", "That email already has an account. Sign in with your password."],
    [
      "Password should be at least 6 characters",
      "The account password is too short. Use at least 6 characters.",
    ],
    [
      "New password should be different from the old password.",
      "The new password must be different from the previous one.",
    ],
    ["Auth session missing!", "Your session expired. Sign in again."],
    ["Email not confirmed", "Confirm your email before signing in. Check your inbox."],
    [
      "Unable to validate email address: invalid format",
      "That email does not look valid. Check it and try again.",
    ],
    [
      "Email link is invalid or has expired",
      "The access link is invalid or has expired. Request a new one.",
    ],
    [
      "new row violates row-level security policy",
      "Your session expired or you do not have permission. Sign in again.",
    ],
    [
      "Falta PUBLIC_SETTINGS_POLICY_ID en .env",
      "The app is missing configuration. Notify the team.",
    ],
    ["User rejected the request", "You cancelled the signature in the wallet."],
    ["timeout after 30s", "The network took too long to respond. Try again."],
    [
      "no wallet detected",
      "We could not find the wallet. Open Lace or Eternl on Preprod and reload the page.",
    ],
  ];

  it.each(cases)("traduce %s", (raw, expected) => {
    silence();
    expect(friendlyError(new Error(raw), "en")).toBe(expected);
  });

  it("respeta los errores que ya son para el usuario", () => {
    const error = new UserFacingError("nothingAccrued");
    expect(friendlyError(error, "en")).toBe("Nothing has accrued to claim yet.");
    expect(friendlyError(error, "es")).toBe("Todavía no hay nada devengado para cobrar.");
  });

  it("traduce al español cuando se pide", () => {
    silence();
    expect(friendlyError(new Error("Network Error"), "es")).toBe(
      "No pudimos conectarnos a la red. Revise su conexión e intente de nuevo.",
    );
  });

  it("usa un mensaje genérico para lo desconocido", () => {
    silence();
    expect(friendlyError(new Error("boom"), "en")).toBe(
      "We could not complete the operation. Try again in a few seconds.",
    );
  });
});
