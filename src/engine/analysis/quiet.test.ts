import { describe, expect, it } from "vitest";
import { defaultEdit, outputDuration, type Edit } from "../timeline/edit";
import {
  ACTIVITY_STEP,
  findQuietSpans,
  MIN_QUIET,
  motionBetween,
  QUIET_PAD,
  rms,
  toGrey,
  withQuietCut,
} from "./quiet";

/** Activity samples for a recording: `still` lists [from, to) seconds where nothing moves. */
function motion(duration: number, still: [number, number][]): number[] {
  return Array.from({ length: Math.round(duration / ACTIVITY_STEP) }, (_, i) => {
    const t = i * ACTIVITY_STEP;
    return still.some(([a, b]) => t >= a - 1e-9 && t < b - 1e-9) ? 0 : 0.05;
  });
}

describe("activity measures", () => {
  it("counts the share of changed pixels, ignoring small noise", () => {
    const a = new Uint8Array(100).fill(100);
    const b = a.slice();
    for (let i = 0; i < 10; i++) b[i] = 200;
    b[50] = 105; // noise below the threshold
    expect(motionBetween(a, b)).toBeCloseTo(0.1);
    expect(motionBetween(a, a)).toBe(0);
  });

  it("turns RGBA into grey and measures loudness", () => {
    expect([...toGrey(new Uint8Array([255, 255, 255, 255, 0, 0, 0, 255]))]).toEqual([255, 0]);
    expect(rms(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5);
    expect(rms(new Float32Array())).toBe(0);
  });
});

describe("findQuietSpans", () => {
  it("finds a still, silent stretch and keeps a lead-in at both edges", () => {
    const spans = findQuietSpans(motion(10, [[3, 7]]), null, 10);
    expect(spans).toHaveLength(1);
    expect(spans[0]?.start).toBeCloseTo(3 + QUIET_PAD);
    expect(spans[0]?.end).toBeCloseTo(7 - QUIET_PAD);
  });

  it("keeps pauses shorter than the minimum", () => {
    expect(findQuietSpans(motion(10, [[3, 3 + MIN_QUIET - 0.4]]), null, 10)).toEqual([]);
  });

  it("does not cut a still screen while someone speaks", () => {
    const m = motion(10, [[2, 8]]);
    const sound = m.map((_, i) => (i * ACTIVITY_STEP >= 4 && i * ACTIVITY_STEP < 5 ? 0.2 : 0));
    const spans = findQuietSpans(m, sound, 10);
    expect(spans).toHaveLength(2);
    expect(spans[0]?.end).toBeCloseTo(4 - QUIET_PAD);
    expect(spans[1]?.start).toBeCloseTo(5 + QUIET_PAD);
  });

  it("cuts a quiet start and end of the recording right to the edge", () => {
    const spans = findQuietSpans(
      motion(10, [
        [0, 2.5],
        [7, 10],
      ]),
      null,
      10,
    );
    expect(spans[0]?.start).toBe(0);
    expect(spans[1]?.end).toBe(10);
  });
});

describe("withQuietCut", () => {
  it("cuts the spans out of the kept segments as one new edit", () => {
    const edit = defaultEdit(10);
    const { edit: next, removed, cuts } = withQuietCut(edit, [{ start: 3, end: 6 }]);
    expect(cuts).toBe(1);
    expect(removed).toBeCloseTo(3);
    expect(next.segments.map((s) => [s.start, s.end])).toEqual([
      [0, 3],
      [6, 10],
    ]);
    expect(new Set(next.segments.map((s) => s.id)).size).toBe(2);
    expect(outputDuration(next)).toBeCloseTo(7);
  });

  it("keeps the speed of a segment and counts removed time at that speed", () => {
    const edit: Edit = { ...defaultEdit(10) };
    edit.segments = [{ id: "a", start: 0, end: 10, speed: 2 }];
    const { edit: next, removed } = withQuietCut(edit, [{ start: 2, end: 4 }]);
    expect(next.segments.every((s) => s.speed === 2)).toBe(true);
    expect(removed).toBeCloseTo(1);
  });

  it("leaves what is already cut alone and never removes everything", () => {
    const edit = defaultEdit(10);
    edit.segments = [
      { id: "a", start: 0, end: 2, speed: 1 },
      { id: "b", start: 5, end: 10, speed: 1 },
    ];
    expect(withQuietCut(edit, [{ start: 2.5, end: 4.5 }]).cuts).toBe(0);
    const all = withQuietCut(edit, [{ start: 0, end: 10 }]);
    expect(all.edit).toBe(edit);
    expect(all.cuts).toBe(0);
  });
});
