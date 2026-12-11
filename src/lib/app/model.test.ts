import { describe, expect, it } from "vitest";

import { FIXED_NOW, STREAM_END, STREAM_START, makeViewStream } from "../../test/fixtures";
import {
  accruedLovelace,
  claimableLovelace,
  creationFeeLovelace,
  feeLovelace,
  formatAda,
  formatDuration,
  progress,
  toAda,
  toLovelace,
} from "./model";
import { streamTotals } from "./useStreams";

describe("model", () => {
  it("calcula el progreso entre el inicio y el fin", () => {
    const stream = makeViewStream();
    expect(progress(stream, STREAM_START)).toBe(0);
    expect(progress(stream, FIXED_NOW)).toBeCloseTo(0.5, 5);
    expect(progress(stream, STREAM_END)).toBe(1);
    expect(progress(stream, STREAM_END + 1)).toBe(1);
    expect(progress(stream, STREAM_START - 1)).toBe(0);
  });

  it("devenga con clamp antes, durante y después del stream", () => {
    const stream = makeViewStream();
    expect(accruedLovelace(stream, STREAM_START - 1)).toBe(0);
    expect(accruedLovelace(stream, FIXED_NOW)).toBe(50_000_000);
    expect(accruedLovelace(stream, STREAM_END + 1)).toBe(100_000_000);
  });

  it("si el stream tiene duración cero devuelve el total", () => {
    const stream = makeViewStream({ start: FIXED_NOW, end: FIXED_NOW });
    expect(accruedLovelace(stream, FIXED_NOW)).toBe(100_000_000);
  });

  it("descuenta lo ya retirado y no cobra streams cancelados", () => {
    const stream = makeViewStream({ withdrawn: 10_000_000 });
    expect(claimableLovelace(stream, FIXED_NOW)).toBe(40_000_000);
    expect(claimableLovelace({ ...stream, status: "cancelled" }, FIXED_NOW)).toBe(0);
  });

  it("calcula el fee en puntos básicos", () => {
    expect(feeLovelace(1_000_000_000, 30)).toBe(3_000_000);
    expect(feeLovelace(0, 30)).toBe(0);
  });

  it("condona la comisión de creación bajo el min-UTxO", () => {
    expect(creationFeeLovelace(600_000_000, 75)).toBe(4_500_000);
    expect(creationFeeLovelace(200_000_000, 75)).toBe(1_500_000);
    expect(creationFeeLovelace(100_000_000, 75)).toBe(0);
  });

  it("convierte y formatea ADA", () => {
    expect(toLovelace(1.5)).toBe(1_500_000);
    expect(toAda(1_500_000)).toBe(1.5);
    expect(formatAda(1_500_000, "en")).toBe("1.50");
    expect(formatAda(1_500_000, "es")).toBe("1,50");
    expect(formatAda(1_000_000_000, "en")).toBe("1,000.00");
  });

  it("formatea duraciones legibles", () => {
    expect(formatDuration(0, "en")).toBe("0h 0m");
    expect(formatDuration(90 * 60_000, "en")).toBe("1h 30m");
    expect(formatDuration(26 * 3_600_000, "en")).toBe("1d 2h");
    expect(formatDuration(26 * 3_600_000, "es")).toBe("1 d 2 h");
    expect(formatDuration(-1, "en")).toBe("0h 0m");
  });

  it("suma totales y comisiones de creación de los streams visibles", () => {
    const streams = [
      makeViewStream({ total: 600_000_000 }),
      makeViewStream({
        id: "b",
        total: 300_000_000,
        start: STREAM_START,
        end: STREAM_END,
      }),
      makeViewStream({
        id: "c",
        status: "cancelled",
        total: 600_000_000,
        withdrawn: 300_000_000,
      }),
      makeViewStream({ id: "d", total: 100_000_000 }),
    ];
    const totals = streamTotals(streams, FIXED_NOW);
    expect(totals.active).toBe(3);
    expect(totals.available).toBe(500_000_000);
    // 4,5 + 2,25 + 4,5 ADA; el stream de 100 ADA queda sin comisión.
    expect(totals.fee).toBe(11_250_000);
  });
});
