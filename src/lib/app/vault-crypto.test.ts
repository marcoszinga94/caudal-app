// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  decrypt,
  deriveKey,
  encrypt,
  fromBase64,
  newSalt,
  randomBytes,
  toBase64,
  VAULT_CHECK,
} from "./vault-crypto";

describe("vault-crypto", () => {
  it("codifica y decodifica base64 sin perder bytes", () => {
    const bytes = randomBytes(32);
    expect(fromBase64(toBase64(bytes))).toEqual(bytes);
  });

  it("genera salts e IVs aleatorios", () => {
    expect(randomBytes(12)).toHaveLength(12);
    expect(newSalt()).not.toBe(newSalt());
    expect(fromBase64(newSalt())).toHaveLength(16);
  });

  it("cifra y descifra con la misma passphrase", async () => {
    const salt = newSalt();
    const key = await deriveKey("caudal-preprod-2026", salt);
    const { ciphertext, iv } = await encrypt(key, VAULT_CHECK);
    expect(ciphertext).not.toContain(VAULT_CHECK);
    await expect(decrypt(key, ciphertext, iv)).resolves.toBe(VAULT_CHECK);
  }, 20_000);

  it("falla al descifrar con otra passphrase", async () => {
    const salt = newSalt();
    const key = await deriveKey("correcta", salt);
    const { ciphertext, iv } = await encrypt(key, VAULT_CHECK);
    const wrong = await deriveKey("incorrecta", salt);
    await expect(decrypt(wrong, ciphertext, iv)).rejects.toThrow();
  }, 30_000);
});
