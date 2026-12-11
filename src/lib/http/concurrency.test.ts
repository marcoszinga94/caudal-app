import { describe, expect, it } from "vitest";
import { mapWithConcurrency } from "./concurrency";

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

describe("mapWithConcurrency", () => {
  it("preserva el orden de los resultados", async () => {
    const result = await mapWithConcurrency([1, 2, 3, 4], 2, async (n) => {
      await wait(n % 2 === 0 ? 1 : 2);
      return n * 2;
    });

    expect(result).toEqual([2, 4, 6, 8]);
  });

  it("respeta el límite de concurrencia", async () => {
    let active = 0;
    let maxActive = 0;

    const result = await mapWithConcurrency(
      Array.from({ length: 10 }, (_, index) => index),
      3,
      async (n) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await wait(1);
        active -= 1;
        return n;
      },
    );

    expect(result).toEqual(Array.from({ length: 10 }, (_, index) => index));
    expect(maxActive).toBeLessThanOrEqual(3);
    expect(maxActive).toBeGreaterThan(1);
  });

  it("devuelve vacío sin llamar al mapper", async () => {
    let calls = 0;
    const result = await mapWithConcurrency([], 3, async () => {
      calls += 1;
      return 1;
    });

    expect(result).toEqual([]);
    expect(calls).toBe(0);
  });

  it("normaliza límites inválidos a 1", async () => {
    let active = 0;
    let maxActive = 0;

    await mapWithConcurrency([1, 2, 3], 0, async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await wait(1);
      active -= 1;
    });

    expect(maxActive).toBe(1);
  });
});
