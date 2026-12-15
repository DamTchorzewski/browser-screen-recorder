import { describe, expect, it } from "vitest";
import { retime } from "./retime";

describe("retime", () => {
  const ramp = new Float32Array([0, 1, 2, 3, 4, 5, 6, 7]);

  it("leaves normal speed untouched", () => {
    expect(retime([ramp], 1)[0]).toBe(ramp);
  });

  it("halves the length at double speed and doubles it at half speed", () => {
    expect([...(retime([ramp], 2)[0] ?? [])]).toEqual([0, 2, 4, 6]);
    const slow = retime([ramp], 0.5)[0] ?? new Float32Array();
    expect(slow).toHaveLength(16);
    expect(slow[1]).toBeCloseTo(0.5);
    expect(slow[15]).toBe(7);
  });

  it("treats every channel the same", () => {
    const [l = new Float32Array(), r = new Float32Array()] = retime([ramp, ramp.map((v) => -v)], 2);
    expect(r).toHaveLength(l.length);
    expect(r[2]).toBe(-4);
  });
});
