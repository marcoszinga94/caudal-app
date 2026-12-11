import { describe, expect, it } from "vitest";
import { FixedWindowLimiter } from "./rateLimit";

describe("FixedWindowLimiter", () => {
  it("permite hasta el límite y bloquea el siguiente", () => {
    const limiter = new FixedWindowLimiter(2, 1_000);

    expect(limiter.check("ip", 0)).toMatchObject({ allowed: true, remaining: 1 });
    expect(limiter.check("ip", 100)).toMatchObject({ allowed: true, remaining: 0 });
    expect(limiter.check("ip", 200)).toMatchObject({
      allowed: false,
      remaining: 0,
      resetAt: 1_000,
    });
  });

  it("reinicia la ventana cuando vence", () => {
    const limiter = new FixedWindowLimiter(1, 1_000);
    limiter.check("ip", 0);

    expect(limiter.check("ip", 999).allowed).toBe(false);
    expect(limiter.check("ip", 1_000)).toMatchObject({
      allowed: true,
      remaining: 0,
      resetAt: 2_000,
    });
  });

  it("separa las claves", () => {
    const limiter = new FixedWindowLimiter(1, 1_000);
    expect(limiter.check("a", 0).allowed).toBe(true);
    expect(limiter.check("a", 0).allowed).toBe(false);
    expect(limiter.check("b", 0).allowed).toBe(true);
  });

  it("poda solo las ventanas vencidas", () => {
    const limiter = new FixedWindowLimiter(1, 1_000);
    limiter.check("vieja", 0);
    limiter.check("nueva", 500);

    limiter.prune(1_000);

    expect(limiter.size).toBe(1);
    expect(limiter.check("nueva", 1_000).allowed).toBe(false);
  });

  it("rechaza límites inválidos", () => {
    expect(() => new FixedWindowLimiter(0, 1_000)).toThrow();
    expect(() => new FixedWindowLimiter(1, 0)).toThrow();
  });
});
