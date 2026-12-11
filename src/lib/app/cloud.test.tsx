import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Cliente Supabase falso y controlable: el hook nunca sale a la red.
const fake = vi.hoisted(() => {
  type Row = { id: string; label: string; ciphertext: string; iv: string };
  type Ctx = {
    table: string;
    op: "select" | "insert" | "update" | "delete";
    payload: Record<string, unknown> | null;
    filters: Record<string, string>;
  };

  const state = {
    session: null as null | { user: { id: string; email?: string } },
    vault: null as Record<string, unknown> | null,
    accounts: [] as Row[],
    otpError: null as Error | null,
    signInError: null as Error | null,
    signUpError: null as Error | null,
    signUpSession: null as null | { user: { id: string; email?: string } },
    signInCalls: 0,
    signUpCalls: 0,
    resetError: null as Error | null,
    updateError: null as Error | null,
    resetCalls: 0,
    updateCalls: 0,
    insertError: null as Error | null,
    deleteError: null as Error | null,
    listener: null as null | ((event: string, session: unknown) => void),
    signOutCalls: 0,
  };

  const resolve = (ctx: Ctx): { data: unknown; error: unknown } => {
    if (ctx.table === "vaults") {
      if (ctx.op === "insert") {
        state.vault = { ...(ctx.payload ?? {}) };
        return { data: null, error: null };
      }
      return { data: state.vault, error: null };
    }
    if (ctx.table === "vault_accounts") {
      if (ctx.op === "insert") {
        if (state.insertError) return { data: null, error: state.insertError };
        const payload = ctx.payload ?? {};
        const row: Row = {
          id: `acc-${state.accounts.length + 1}`,
          label: String(payload.label ?? ""),
          ciphertext: String(payload.ciphertext ?? ""),
          iv: String(payload.iv ?? ""),
        };
        state.accounts.push(row);
        return { data: { id: row.id, label: row.label }, error: null };
      }
      if (ctx.op === "update") {
        const payload = ctx.payload ?? {};
        state.accounts = state.accounts.map((row) =>
          row.id === ctx.filters.id
            ? {
                ...row,
                label: String(payload.label ?? row.label),
                ciphertext: String(payload.ciphertext ?? row.ciphertext),
                iv: String(payload.iv ?? row.iv),
              }
            : row,
        );
        return { data: null, error: null };
      }
      if (ctx.op === "delete") {
        if (state.deleteError) return { data: null, error: state.deleteError };
        state.accounts = state.accounts.filter((row) => row.id !== ctx.filters.id);
        return { data: null, error: null };
      }
      return { data: state.accounts, error: null };
    }
    return { data: null, error: null };
  };

  const from = (table: string) => {
    const ctx: Ctx = { table, op: "select", payload: null, filters: {} };
    const builder = {
      select: () => builder,
      insert: (payload: Record<string, unknown>) => {
        ctx.op = "insert";
        ctx.payload = payload;
        return builder;
      },
      update: (payload: Record<string, unknown>) => {
        ctx.op = "update";
        ctx.payload = payload;
        return builder;
      },
      delete: () => {
        ctx.op = "delete";
        return builder;
      },
      eq: (column: string, value: string) => {
        ctx.filters[column] = value;
        return builder;
      },
      order: () => builder,
      maybeSingle: async () => resolve(ctx),
      single: async () => {
        const result = resolve(ctx);
        return ctx.op === "select" ? result : result;
      },
      then: (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
        Promise.resolve(resolve(ctx)).then(onFulfilled, onRejected),
    };
    return builder;
  };

  const client = {
    auth: {
      getSession: async () => ({ data: { session: state.session } }),
      onAuthStateChange: (listener: (event: string, session: unknown) => void) => {
        state.listener = listener;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      signInWithOtp: async () => ({ error: state.otpError }),
      signInWithPassword: async (credentials: { email: string; password: string }) => {
        state.signInCalls += 1;
        if (state.signInError) {
          return { data: { session: null, user: null }, error: state.signInError };
        }
        const next = { user: { id: "user-1", email: credentials.email } };
        state.session = next;
        state.listener?.("SIGNED_IN", next);
        return { data: { session: next, user: next.user }, error: null };
      },
      signUp: async (credentials: { email: string; password: string }) => {
        state.signUpCalls += 1;
        if (state.signUpError) {
          return { data: { session: null, user: null }, error: state.signUpError };
        }
        const next = state.signUpSession;
        if (next) {
          state.session = next;
          state.listener?.("SIGNED_IN", next);
        }
        return {
          data: { session: next, user: next?.user ?? { id: "user-1", email: credentials.email } },
          error: null,
        };
      },
      resetPasswordForEmail: async () => {
        state.resetCalls += 1;
        return { data: {}, error: state.resetError };
      },
      updateUser: async () => {
        state.updateCalls += 1;
        return { data: { user: null }, error: state.updateError };
      },
      signOut: async () => {
        state.signOutCalls += 1;
        state.session = null;
        return { error: null };
      },
    },
    from,
  };

  return { state, client };
});

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => fake.client,
}));

vi.mock("./vault-crypto", () => ({
  VAULT_CHECK: "check",
  newSalt: () => "salt-1",
  deriveKey: async (passphrase: string, salt: string) => ({ passphrase, salt }),
  encrypt: async (key: { passphrase: string }, text: string) => ({
    ciphertext: `${key.passphrase}|${text}`,
    iv: key.passphrase,
  }),
  decrypt: async (key: { passphrase: string }, ciphertext: string, iv: string) => {
    const [passphrase, ...rest] = ciphertext.split("|");
    return passphrase === key.passphrase && iv === key.passphrase ? rest.join("|") : "mismatch";
  },
}));

const ENABLED = {
  PUBLIC_SUPABASE_URL: "https://supabase.test",
  PUBLIC_SUPABASE_ANON_KEY: "anon-key",
};

const WORDS =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

async function loadCloud() {
  vi.resetModules();
  return import("./cloud");
}

const seedVault = (passphrase: string) => {
  fake.state.vault = {
    salt: "salt-1",
    verifier: `${passphrase}|check`,
    verifier_iv: passphrase,
  };
};

beforeEach(() => {
  fake.state.session = null;
  fake.state.vault = null;
  fake.state.accounts = [];
  fake.state.otpError = null;
  fake.state.signInError = null;
  fake.state.signUpError = null;
  fake.state.signUpSession = null;
  fake.state.signInCalls = 0;
  fake.state.signUpCalls = 0;
  fake.state.resetError = null;
  fake.state.updateError = null;
  fake.state.resetCalls = 0;
  fake.state.updateCalls = 0;
  fake.state.insertError = null;
  fake.state.deleteError = null;
  fake.state.listener = null;
  fake.state.signOutCalls = 0;
  vi.stubEnv("PUBLIC_SUPABASE_URL", ENABLED.PUBLIC_SUPABASE_URL);
  vi.stubEnv("PUBLIC_SUPABASE_ANON_KEY", ENABLED.PUBLIC_SUPABASE_ANON_KEY);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("useCloudVault", () => {
  it("queda deshabilitado sin credenciales de Supabase", async () => {
    vi.stubEnv("PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("PUBLIC_SUPABASE_ANON_KEY", "");
    const { useCloudVault, isCloudConfigured } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());

    expect(isCloudConfigured).toBe(false);
    expect(result.current.configured).toBe(false);
    expect(result.current.status).toBe("disabled");
    expect(result.current.accounts).toEqual([]);
  });

  it("prefiere las credenciales NEXT_PUBLIC_ de la integración", async () => {
    vi.stubEnv("PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("PUBLIC_SUPABASE_ANON_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://supabase-integration.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "integration-anon-key");
    const { isCloudConfigured } = await loadCloud();

    expect(isCloudConfigured).toBe(true);
  });

  it("sin sesión queda en signedOut y manda el link de acceso", async () => {
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    await act(async () => {
      await expect(result.current.sendLink("vos@ejemplo.com")).resolves.toBe(true);
    });
    expect(result.current.error).toBeNull();
    expect(result.current.busy).toBe(false);
  });

  it("muestra el error si el link falla", async () => {
    fake.state.otpError = new Error("email rate limit exceeded");
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    await act(async () => {
      await expect(result.current.sendLink("vos@ejemplo.com")).resolves.toBe(false);
    });
    expect(result.current.error).toBe(
      "Too many emails were sent. Wait a few minutes and try again.",
    );
  });

  it("inicia sesión con email y contraseña", async () => {
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    await act(async () => {
      await expect(result.current.signIn("vos@ejemplo.com", "clave-2026")).resolves.toBe(true);
    });
    expect(result.current.error).toBeNull();
    expect(result.current.status).toBe("locked");
    expect(fake.state.signInCalls).toBe(1);
  });

  it("muestra el error si las credenciales son incorrectas", async () => {
    fake.state.signInError = new Error("Invalid login credentials");
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    await act(async () => {
      await expect(result.current.signIn("vos@ejemplo.com", "mala")).resolves.toBe(false);
    });
    expect(result.current.error).toBe("Incorrect email or password. Check them and try again.");
    expect(result.current.status).toBe("signedOut");
  });

  it("crea la cuenta y pide confirmar el email", async () => {
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    await act(async () => {
      await expect(result.current.signUp("vos@ejemplo.com", "clave-2026")).resolves.toBe(
        "confirmEmail",
      );
    });
    expect(result.current.error).toBeNull();
    expect(fake.state.signUpCalls).toBe(1);
  });

  it("crea la cuenta y entra directo si no hace falta confirmar", async () => {
    fake.state.signUpSession = { user: { id: "user-1", email: "vos@ejemplo.com" } };
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    await act(async () => {
      await expect(result.current.signUp("vos@ejemplo.com", "clave-2026")).resolves.toBe(
        "signedIn",
      );
    });
    expect(result.current.status).toBe("locked");
  });

  it("rechaza una contraseña de cuenta corta", async () => {
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    await act(async () => {
      await expect(result.current.signUp("vos@ejemplo.com", "123")).resolves.toBe("error");
    });
    expect(result.current.error).toBe(
      "The account password is too short. Use at least 6 characters.",
    );
    expect(fake.state.signUpCalls).toBe(0);
  });

  it("avisa si el email ya está registrado", async () => {
    fake.state.signUpError = new Error("User already registered");
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    await act(async () => {
      await expect(result.current.signUp("vos@ejemplo.com", "clave-2026")).resolves.toBe("error");
    });
    expect(result.current.error).toBe(
      "That email already has an account. Sign in with your password.",
    );
  });

  it("manda el link para cambiar la contraseña", async () => {
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    await act(async () => {
      await expect(result.current.resetPassword("vos@ejemplo.com")).resolves.toBe(true);
    });
    expect(result.current.error).toBeNull();
    expect(fake.state.resetCalls).toBe(1);
  });

  it("muestra el error si el link de recuperación falla", async () => {
    fake.state.resetError = new Error("email rate limit exceeded");
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    await act(async () => {
      await expect(result.current.resetPassword("vos@ejemplo.com")).resolves.toBe(false);
    });
    expect(result.current.error).toBe(
      "Too many emails were sent. Wait a few minutes and try again.",
    );
  });

  it("activa la recuperación y actualiza la contraseña", async () => {
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    act(() => {
      fake.state.listener?.("PASSWORD_RECOVERY", {
        user: { id: "user-1", email: "vos@ejemplo.com" },
      });
    });
    expect(result.current.recovery).toBe(true);
    expect(result.current.status).toBe("locked");

    await act(async () => {
      await expect(result.current.updatePassword("nueva-clave-2026")).resolves.toBe(true);
    });
    expect(result.current.recovery).toBe(false);
    expect(result.current.error).toBeNull();
    expect(fake.state.updateCalls).toBe(1);
  });

  it("rechaza una contraseña nueva corta y muestra el error de Supabase", async () => {
    fake.state.session = { user: { id: "user-1" } };
    fake.state.updateError = new Error("New password should be different from the old password.");
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("locked"));

    await act(async () => {
      await expect(result.current.updatePassword("123")).resolves.toBe(false);
    });
    expect(result.current.error).toBe(
      "The account password is too short. Use at least 6 characters.",
    );
    expect(fake.state.updateCalls).toBe(0);

    await act(async () => {
      await expect(result.current.updatePassword("nueva-clave-2026")).resolves.toBe(false);
    });
    expect(result.current.error).toBe("The new password must be different from the previous one.");
  });

  it("crea el vault la primera vez y queda desbloqueado", async () => {
    fake.state.session = { user: { id: "user-1", email: "vos@ejemplo.com" } };
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("locked"));

    await act(async () => {
      await result.current.unlock("clave-segura-2026");
    });

    expect(result.current.status).toBe("unlocked");
    expect(result.current.email).toBe("vos@ejemplo.com");
    expect(fake.state.vault).toMatchObject({ salt: "salt-1", verifier: "clave-segura-2026|check" });
    expect(result.current.accounts).toEqual([]);
  });

  it("rechaza una passphrase corta al crear el vault", async () => {
    fake.state.session = { user: { id: "user-1" } };
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("locked"));

    await act(async () => {
      await result.current.unlock("corta");
    });

    expect(result.current.error).toBe("The vault password must be at least 12 characters.");
    expect(fake.state.vault).toBeNull();
  });

  it("carga y descifra las cuentas existentes", async () => {
    fake.state.session = { user: { id: "user-1", email: "vos@ejemplo.com" } };
    seedVault("clave-segura-2026");
    fake.state.accounts = [
      {
        id: "a1",
        label: "Empresa",
        ciphertext: `clave-segura-2026|${WORDS}`,
        iv: "clave-segura-2026",
      },
    ];
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("locked"));

    await act(async () => {
      await result.current.unlock("clave-segura-2026");
    });

    expect(result.current.status).toBe("unlocked");
    expect(result.current.accounts).toEqual([{ id: "a1", label: "Empresa", words: WORDS }]);
    // El label legacy se migra a la columna cifrada.
    expect(fake.state.accounts[0].label).toBe("Cuenta");
    expect(fake.state.accounts[0].ciphertext).toContain('"label":"Empresa"');
  });

  it("rechaza una passphrase incorrecta", async () => {
    fake.state.session = { user: { id: "user-1" } };
    seedVault("clave-segura-2026");
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("locked"));

    await act(async () => {
      await result.current.unlock("otra");
    });

    expect(result.current.status).toBe("locked");
    expect(result.current.error).toBe("The vault password is incorrect.");
  });

  it("agrega, edita y borra cuentas", async () => {
    fake.state.session = { user: { id: "user-1" } };
    seedVault("clave-segura-2026");
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("locked"));

    await act(async () => {
      await result.current.unlock("clave-segura-2026");
    });

    await act(async () => {
      await expect(result.current.add("Admin", WORDS)).resolves.toBe(true);
    });
    expect(result.current.accounts).toHaveLength(1);
    expect(result.current.accounts[0].label).toBe("Admin");
    expect(fake.state.accounts[0].label).toBe("Cuenta");
    expect(fake.state.accounts[0].ciphertext).toContain('"label":"Admin"');

    await act(async () => {
      await expect(result.current.edit("acc-1", "Trabajador", WORDS)).resolves.toBe(true);
    });
    expect(result.current.accounts[0].label).toBe("Trabajador");

    await act(async () => {
      await result.current.remove("acc-1");
    });
    expect(result.current.accounts).toEqual([]);
  });

  it("valida la frase semilla antes de cifrar", async () => {
    fake.state.session = { user: { id: "user-1" } };
    seedVault("clave-segura-2026");
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("locked"));

    await act(async () => {
      await result.current.unlock("clave-segura-2026");
    });

    await act(async () => {
      await expect(result.current.add("Corta", "abandon abandon abandon")).resolves.toBe(false);
    });
    expect(result.current.error).toBe("The seed phrase must have at least 12 words.");
    expect(result.current.accounts).toEqual([]);
  });

  it("importa las cuentas locales", async () => {
    fake.state.session = { user: { id: "user-1" } };
    seedVault("clave-segura-2026");
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("locked"));

    await act(async () => {
      await result.current.unlock("clave-segura-2026");
    });

    await act(async () => {
      await expect(
        result.current.importLocal([
          { id: "l1", label: "Local", words: WORDS },
          { id: "l2", label: "Otra", words: WORDS },
        ]),
      ).resolves.toBe(true);
    });
    expect(result.current.accounts).toHaveLength(2);
    expect(result.current.accounts.map((account) => account.label)).toEqual(["Local", "Otra"]);
  });

  it("reporta errores al guardar y borrar", async () => {
    fake.state.session = { user: { id: "user-1" } };
    seedVault("clave-segura-2026");
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("locked"));

    await act(async () => {
      await result.current.unlock("clave-segura-2026");
    });

    fake.state.insertError = new Error("new row violates row-level security policy");
    await act(async () => {
      await expect(result.current.add("Admin", WORDS)).resolves.toBe(false);
    });
    expect(result.current.error).toBe(
      "Your session expired or you do not have permission. Sign in again.",
    );

    fake.state.insertError = null;
    fake.state.deleteError = new Error("Network Error");
    await act(async () => {
      await result.current.remove("acc-1");
    });
    expect(result.current.error).toBe(
      "We could not reach the network. Check your connection and try again.",
    );
  });

  it("bloquea, cierra sesión y resetea al cambiar de usuario", async () => {
    fake.state.session = { user: { id: "user-1", email: "vos@ejemplo.com" } };
    seedVault("clave-segura-2026");
    fake.state.accounts = [
      { id: "a1", label: "Uno", ciphertext: `clave-segura-2026|${WORDS}`, iv: "clave-segura-2026" },
    ];
    const { useCloudVault } = await loadCloud();
    const { result } = renderHook(() => useCloudVault());
    await waitFor(() => expect(result.current.status).toBe("locked"));

    await act(async () => {
      await result.current.unlock("clave-segura-2026");
    });
    expect(result.current.accounts).toHaveLength(1);

    act(() => {
      result.current.lock();
    });
    expect(result.current.status).toBe("locked");
    expect(result.current.accounts).toEqual([]);

    fake.state.session = { user: { id: "user-1", email: "vos@ejemplo.com" } };
    await act(async () => {
      await result.current.signOut();
    });
    expect(fake.state.signOutCalls).toBe(1);
    expect(result.current.accounts).toEqual([]);

    fake.state.session = { user: { id: "user-2" } };
    act(() => {
      fake.state.listener?.("SIGNED_IN", { user: { id: "user-2" } });
    });
    expect(result.current.status).toBe("locked");
  });
});
