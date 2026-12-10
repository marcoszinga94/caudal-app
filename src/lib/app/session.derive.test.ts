// @vitest-environment node
import { describe, expect, it } from "vitest";

import { connectLocalAccount } from "./session";

const MNEMONIC =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

describe("connectLocalAccount", () => {
  it("deriva una wallet de preprod desde el mnemonic", async () => {
    const next = await connectLocalAccount({ id: "a1", label: "Test", words: MNEMONIC });
    expect(next.address).toMatch(/^addr_test1/);
    expect(next.pkh).toHaveLength(56);
    expect(next.roles).toContain("empresa");
  }, 20_000);
});
