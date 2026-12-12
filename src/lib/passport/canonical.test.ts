import { describe, expect, it } from "vitest";

import { canonicalize } from "./canonical";

describe("canonicalize", () => {
  it("ordena claves recursivamente y no deja espacios", () => {
    expect(
      canonicalize({
        z: 1,
        a: { d: [3, { b: 2, a: 1 }], c: true },
      }),
    ).toBe('{"a":{"c":true,"d":[3,{"a":1,"b":2}]},"z":1}');
  });

  it("produce el mismo string para objetos equivalentes con distinto orden", () => {
    const one = { type: "passport", metrics: { earned: 10, streams: 1 }, sources: ["b", "a"] };
    const two = { sources: ["b", "a"], metrics: { streams: 1, earned: 10 }, type: "passport" };
    expect(canonicalize(one)).toBe(canonicalize(two));
  });

  it("omite undefined pero conserva null y arrays ordenados", () => {
    expect(canonicalize({ a: undefined, b: null, c: ["z", "a"] })).toBe('{"b":null,"c":["z","a"]}');
  });

  it("rechaza números no finitos", () => {
    expect(() => canonicalize({ value: Number.NaN })).toThrow(/Non-finite/);
  });
});
