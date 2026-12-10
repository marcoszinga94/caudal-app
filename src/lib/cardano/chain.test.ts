import type { UTxO } from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import { FIXED_NOW, STREAM_END, STREAM_START, makeStream } from "../../test/fixtures";
import { accruedAt, decodeStream, feeFor, lovelaceOf } from "./chain";

describe("chain", () => {
  it("decodifica el datum de un stream", () => {
    const stream = makeStream();
    const decoded = decodeStream(stream.utxo, stream.utxo.output.plutusData ?? "");
    expect(decoded).toMatchObject({
      sender: stream.sender,
      recipient: stream.recipient,
      total: stream.total,
      start: stream.start,
      end: stream.end,
      withdrawn: stream.withdrawn,
    });
  });

  it("devenga con clamp", () => {
    const total = 100_000_000;
    const start = STREAM_START;
    const end = STREAM_END;
    expect(accruedAt(total, start, end, start - 1)).toBe(0);
    expect(accruedAt(total, start, end, FIXED_NOW)).toBe(50_000_000);
    expect(accruedAt(total, start, end, end + 1)).toBe(total);
    expect(accruedAt(total, end, end, FIXED_NOW)).toBe(total);
  });

  it("calcula el fee del protocolo", () => {
    expect(feeFor(1_000_000_000, 30)).toBe(3_000_000);
    expect(feeFor(1, 30)).toBe(0);
  });

  it("lee solo el lovelace del UTxO", () => {
    const utxo = {
      input: { txHash: "aa".repeat(32), outputIndex: 0 },
      output: {
        address: "addr_test1holder",
        amount: [
          { unit: "lovelace", quantity: "5000000" },
          { unit: "policy" + "00", quantity: "1" },
        ],
      },
    } as UTxO;
    expect(lovelaceOf(utxo)).toBe(5_000_000);
    expect(lovelaceOf({ ...utxo, output: { ...utxo.output, amount: [] } })).toBe(0);
  });
});
