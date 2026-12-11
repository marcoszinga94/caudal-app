import { describe, expect, it } from "vitest";

import { explorerTxUrl } from "./explorer";

describe("explorerTxUrl", () => {
  it("apunta al explorer de preprod", () => {
    expect(explorerTxUrl("abc", "preprod")).toBe("https://preprod.cardanoscan.io/transaction/abc");
  });

  it("apunta al explorer de mainnet", () => {
    expect(explorerTxUrl("abc", "mainnet")).toBe("https://cardanoscan.io/transaction/abc");
  });
});
