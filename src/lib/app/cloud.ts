import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";

import { friendlyError, UserFacingError } from "./errors";
import { localizePath, type Locale } from "../../i18n";
import type { LocalAccount } from "./session";
import { decrypt, deriveKey, encrypt, newSalt, VAULT_CHECK } from "./vault-crypto";

// Vault de cuentas de prueba en Supabase. El cliente cifra antes de subir y
// descifra después de bajar: el servidor nunca ve frases ni passphrases.

export const MIN_PASSPHRASE = 12;
/** Mínimo por defecto de Supabase para contraseñas de cuenta. */
export const MIN_ACCOUNT_PASSWORD = 6;

// La integración de Supabase de Vercel publica `NEXT_PUBLIC_*`; las variables
// manuales antiguas usan `PUBLIC_*`. Se prioriza la integración y se conserva
// el fallback para no romper entornos locales o despliegues sin conectar.
const env = import.meta.env as unknown as Record<string, string | undefined>;
const url = (env.NEXT_PUBLIC_SUPABASE_URL ?? env.PUBLIC_SUPABASE_URL)?.trim();
const anonKey = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? env.PUBLIC_SUPABASE_ANON_KEY)?.trim();

export const isCloudConfigured = Boolean(url && anonKey);

let client: SupabaseClient | null = null;

function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(url ?? "", anonKey ?? "", {
      auth: { persistSession: true, detectSessionInUrl: true, flowType: "pkce" },
    });
  }
  return client;
}

function normalizeWords(mnemonic: string): string {
  const words = mnemonic.trim().split(/\s+/).filter(Boolean);
  if (words.length < 12) {
    throw new UserFacingError("seedTooShort");
  }
  return words.join(" ");
}

type VaultRow = { salt: string; verifier: string; verifier_iv: string };
type AccountRow = { id: string; label: string; ciphertext: string; iv: string };

const DEFAULT_LABEL = "Cuenta";

type AccountPayload = { label: string; words: string };

const encodePayload = (label: string, words: string): string =>
  JSON.stringify({ label, words } satisfies AccountPayload);

/** Nuevos rows guardan `{label, words}`; los viejos, solo la frase. */
const decodePayload = (plaintext: string, fallbackLabel: string): AccountPayload => {
  try {
    const parsed: unknown = JSON.parse(plaintext);
    if (parsed && typeof parsed === "object") {
      const payload = parsed as Record<string, unknown>;
      if (typeof payload.label === "string" && typeof payload.words === "string") {
        return { label: payload.label, words: payload.words };
      }
    }
  } catch {
    // Frase semilla legacy guardada como texto plano.
  }
  return { label: fallbackLabel, words: plaintext };
};

export type CloudStatus = "disabled" | "signedOut" | "locked" | "unlocked";

/** `confirmEmail`: Supabase exige confirmar el mail antes de abrir sesión. */
export type SignUpOutcome = "signedIn" | "confirmEmail" | "error";

export function useCloudVault(locale: Locale = "en") {
  const [session, setSession] = useState<Session | null>(null);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [accounts, setAccounts] = useState<LocalAccount[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState(false);
  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isCloudConfigured) return;
    const sb = supabase();
    void sb.auth.getSession().then(({ data }) => {
      userIdRef.current = data.session?.user.id ?? null;
      setSession(data.session);
    });
    const { data } = sb.auth.onAuthStateChange((event, next) => {
      const nextId = next?.user.id ?? null;
      if (nextId !== userIdRef.current) {
        userIdRef.current = nextId;
        setKey(null);
        setAccounts([]);
      }
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (event === "SIGNED_OUT") setRecovery(false);
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, [locale]);

  const status: CloudStatus = !isCloudConfigured
    ? "disabled"
    : !session
      ? "signedOut"
      : key
        ? "unlocked"
        : "locked";

  const signIn = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        const { error: authError } = await supabase().auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        return true;
      } catch (err) {
        setError(friendlyError(err, locale));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [locale],
  );

  const signUp = useCallback(
    async (email: string, password: string): Promise<SignUpOutcome> => {
      setBusy(true);
      setError(null);
      try {
        if (password.length < MIN_ACCOUNT_PASSWORD) {
          throw new UserFacingError("passwordTooShort", { min: MIN_ACCOUNT_PASSWORD });
        }
        const { data, error: authError } = await supabase().auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: `${window.location.origin}${localizePath("/app", locale)}` },
        });
        if (authError) throw authError;
        return data.session ? "signedIn" : "confirmEmail";
      } catch (err) {
        setError(friendlyError(err, locale));
        return "error";
      } finally {
        setBusy(false);
      }
    },
    [locale],
  );

  const resetPassword = useCallback(
    async (email: string): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        const { error: authError } = await supabase().auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}${localizePath("/reset-password", locale)}`,
        });
        if (authError) throw authError;
        return true;
      } catch (err) {
        setError(friendlyError(err, locale));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [locale],
  );

  const updatePassword = useCallback(
    async (password: string): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        if (password.length < MIN_ACCOUNT_PASSWORD) {
          throw new UserFacingError("passwordTooShort", { min: MIN_ACCOUNT_PASSWORD });
        }
        const { error: authError } = await supabase().auth.updateUser({ password });
        if (authError) throw authError;
        setRecovery(false);
        return true;
      } catch (err) {
        setError(friendlyError(err, locale));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [locale],
  );

  const sendLink = useCallback(
    async (email: string): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        const { error: authError } = await supabase().auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: `${window.location.origin}${localizePath("/app", locale)}` },
        });
        if (authError) throw authError;
        return true;
      } catch (err) {
        setError(friendlyError(err, locale));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [locale],
  );

  const signOut = useCallback(async (): Promise<void> => {
    try {
      await supabase().auth.signOut();
    } catch (err) {
      setError(friendlyError(err, locale));
    } finally {
      setKey(null);
      setAccounts([]);
      setRecovery(false);
    }
  }, [locale]);

  const lock = useCallback((): void => {
    setKey(null);
    setAccounts([]);
  }, [locale]);

  const loadAccounts = useCallback(
    async (derived: CryptoKey, userId: string): Promise<LocalAccount[]> => {
      const { data, error: rowsError } = await supabase()
        .from("vault_accounts")
        .select("id, label, ciphertext, iv")
        .eq("user_id", userId)
        .order("created_at", { ascending: true });
      if (rowsError) throw rowsError;
      return Promise.all(
        ((data ?? []) as AccountRow[]).map(async (row) => {
          const plaintext = await decrypt(derived, row.ciphertext, row.iv);
          const payload = decodePayload(plaintext, row.label);

          // Migra los labels legacy que estaban en la columna plana.
          if (payload.words === plaintext) {
            try {
              const { ciphertext, iv } = await encrypt(
                derived,
                encodePayload(payload.label, payload.words),
              );
              await supabase()
                .from("vault_accounts")
                .update({ label: DEFAULT_LABEL, ciphertext, iv })
                .eq("id", row.id);
            } catch {
              // Si falla la migración, la cuenta se sigue leyendo.
            }
          }

          return { id: row.id, label: payload.label, words: payload.words };
        }),
      );
    },
    [locale],
  );

  const unlock = useCallback(
    async (passphrase: string): Promise<void> => {
      if (!session) return;
      setBusy(true);
      setError(null);
      try {
        const sb = supabase();
        const userId = session.user.id;
        const { data, error: vaultError } = await sb
          .from("vaults")
          .select("salt, verifier, verifier_iv")
          .eq("user_id", userId)
          .maybeSingle();
        if (vaultError) throw vaultError;
        const vault = data as VaultRow | null;

        let derived: CryptoKey;
        if (!vault) {
          if (passphrase.length < MIN_PASSPHRASE) {
            throw new UserFacingError("vaultPassphraseShort", { min: MIN_PASSPHRASE });
          }
          const salt = newSalt();
          derived = await deriveKey(passphrase, salt);
          const verifier = await encrypt(derived, VAULT_CHECK);
          const { error: insertError } = await sb.from("vaults").insert({
            user_id: userId,
            salt,
            verifier: verifier.ciphertext,
            verifier_iv: verifier.iv,
          });
          if (insertError) throw insertError;
        } else {
          derived = await deriveKey(passphrase, vault.salt);
          const check = await decrypt(derived, vault.verifier, vault.verifier_iv);
          if (check !== VAULT_CHECK) {
            throw new UserFacingError("vaultPasswordWrong");
          }
        }

        setAccounts(await loadAccounts(derived, userId));
        setKey(derived);
      } catch (err) {
        setError(friendlyError(err, locale));
      } finally {
        setBusy(false);
      }
    },
    [session, loadAccounts, locale],
  );

  const add = useCallback(
    async (label: string, words: string): Promise<boolean> => {
      if (!key || !session) return false;
      setError(null);
      try {
        const normalized = normalizeWords(words);
        const nextLabel = label.trim() || DEFAULT_LABEL;
        const { ciphertext, iv } = await encrypt(key, encodePayload(nextLabel, normalized));
        const { data, error: insertError } = await supabase()
          .from("vault_accounts")
          .insert({
            user_id: session.user.id,
            // La columna plana queda genérica; el label real va cifrado.
            label: DEFAULT_LABEL,
            ciphertext,
            iv,
          })
          .select("id")
          .single();
        if (insertError) throw insertError;
        const row = data as { id: string };
        setAccounts((prev) => [...prev, { id: row.id, label: nextLabel, words: normalized }]);
        return true;
      } catch (err) {
        setError(friendlyError(err, locale));
        return false;
      }
    },
    [key, session, locale],
  );

  const edit = useCallback(
    async (id: string, label: string, words: string): Promise<boolean> => {
      if (!key || !session) return false;
      setError(null);
      try {
        const normalized = normalizeWords(words);
        const nextLabel = label.trim() || DEFAULT_LABEL;
        const { ciphertext, iv } = await encrypt(key, encodePayload(nextLabel, normalized));
        const { error: updateError } = await supabase()
          .from("vault_accounts")
          .update({ label: DEFAULT_LABEL, ciphertext, iv })
          .eq("id", id)
          .eq("user_id", session.user.id);
        if (updateError) throw updateError;
        setAccounts((prev) =>
          prev.map((account) =>
            account.id === id ? { ...account, label: nextLabel, words: normalized } : account,
          ),
        );
        return true;
      } catch (err) {
        setError(friendlyError(err, locale));
        return false;
      }
    },
    [key, locale],
  );

  const remove = useCallback(
    async (id: string): Promise<void> => {
      if (!session) return;
      setError(null);
      try {
        const { error: deleteError } = await supabase()
          .from("vault_accounts")
          .delete()
          .eq("id", id)
          .eq("user_id", session.user.id);
        if (deleteError) throw deleteError;
        setAccounts((prev) => prev.filter((account) => account.id !== id));
      } catch (err) {
        setError(friendlyError(err, locale));
      }
    },
    [locale, session],
  );

  const importLocal = useCallback(
    async (local: LocalAccount[]): Promise<boolean> => {
      if (!key || !session || local.length === 0) return false;
      setError(null);
      try {
        for (const account of local) {
          const { ciphertext, iv } = await encrypt(
            key,
            encodePayload(account.label, account.words),
          );
          const { data, error: insertError } = await supabase()
            .from("vault_accounts")
            .insert({
              user_id: session.user.id,
              label: DEFAULT_LABEL,
              ciphertext,
              iv,
            })
            .select("id")
            .single();
          if (insertError) throw insertError;
          const row = data as { id: string };
          setAccounts((prev) => [
            ...prev,
            { id: row.id, label: account.label, words: account.words },
          ]);
        }
        return true;
      } catch (err) {
        setError(friendlyError(err, locale));
        return false;
      }
    },
    [key, session, locale],
  );

  return {
    configured: isCloudConfigured,
    status,
    email: session?.user.email ?? null,
    accounts,
    busy,
    error,
    recovery,
    sendLink,
    signIn,
    signUp,
    resetPassword,
    updatePassword,
    signOut,
    lock,
    unlock,
    add,
    edit,
    remove,
    importLocal,
  };
}

// ---------------------------- ALIAS COMPARTIDOS -------------------------------
// Los alias no son secretos: se guardan en texto plano con RLS por usuario.
// La app sigue usando localStorage como fallback si no hay sesión o tabla.

export type CloudAliasStatus = "disabled" | "signedOut" | "ready";
export type CloudAliases = Record<string, string>;

export async function cloudAliasStatus(): Promise<CloudAliasStatus> {
  if (!isCloudConfigured) return "disabled";
  try {
    const sb = supabase();
    const { data } = await sb.auth.getSession();
    if (!data.session) return "signedOut";
    // Si la tabla no existe (migración pendiente), no ofrecemos compartir.
    const { error } = await sb
      .from("aliases")
      .select("pkh", { head: true, count: "exact" })
      .limit(1);
    return error ? "disabled" : "ready";
  } catch {
    return "signedOut";
  }
}

export async function listCloudAliases(): Promise<CloudAliases> {
  if (!isCloudConfigured) return {};
  try {
    const sb = supabase();
    const { data: sessionData } = await sb.auth.getSession();
    if (!sessionData.session) return {};
    const { data, error } = await sb.from("aliases").select("pkh,label");
    if (error) return {};
    const rows = (data ?? []) as Array<{ pkh?: unknown; label?: unknown }>;
    return Object.fromEntries(
      rows.flatMap((row) =>
        typeof row.pkh === "string" && typeof row.label === "string" ? [[row.pkh, row.label]] : [],
      ),
    );
  } catch {
    return {};
  }
}

export async function saveCloudAlias(pkh: string, label: string): Promise<boolean> {
  if (!isCloudConfigured) return false;
  try {
    const sb = supabase();
    const { data: sessionData } = await sb.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) return false;
    const clean = label.trim();
    const { error } = clean
      ? await sb
          .from("aliases")
          .upsert({ user_id: user.id, pkh, label: clean }, { onConflict: "user_id,pkh" })
      : await sb.from("aliases").delete().eq("user_id", user.id).eq("pkh", pkh);
    return !error;
  } catch {
    return false;
  }
}

export type CloudVault = ReturnType<typeof useCloudVault>;
