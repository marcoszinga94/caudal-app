// Cifrado del vault de cuentas de prueba. Todo pasa en el navegador: la
// passphrase nunca se envía y Supabase solo guarda ciphertext.
//
//   passphrase ──Argon2id(salt)──► clave de 32 bytes ──AES-256-GCM──► ciphertext
//
// El salt es de 16 bytes por vault y el IV de 12 bytes por registro.

import { argon2id } from "hash-wasm";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const VAULT_CHECK = "caudal-vault";

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(length));
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export const newSalt = (): string => toBase64(randomBytes(16));

export async function deriveKey(passphrase: string, saltBase64: string): Promise<CryptoKey> {
  const hash = await argon2id({
    password: passphrase,
    salt: fromBase64(saltBase64),
    parallelism: 1,
    iterations: 3,
    memorySize: 65_536,
    hashLength: 32,
    outputType: "binary",
  });
  const keyBytes = Uint8Array.from(hash);
  return crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

export async function encrypt(
  key: CryptoKey,
  plaintext: string,
): Promise<{ ciphertext: string; iv: string }> {
  const iv = randomBytes(12);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(plaintext),
  );
  return { ciphertext: toBase64(new Uint8Array(encrypted)), iv: toBase64(iv) };
}

export async function decrypt(key: CryptoKey, ciphertext: string, iv: string): Promise<string> {
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(iv) },
    key,
    fromBase64(ciphertext),
  );
  return decoder.decode(decrypted);
}
