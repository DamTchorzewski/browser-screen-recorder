import { describe, expect, it } from "vitest";
import { suggestZooms, withSuggestedZooms } from "./suggest";
import {
  buildTrack,
  detectClicks,
  clickAt,
  cursorAt,
  type CursorTrack,
  recordedCursorBox,
  smoothPoints,
} from "./track";
import type { TrackerFrame } from "./tracker";

const frame = (t: number, x: number | null, y: number | null, change = 0): TrackerFrame => ({
  t,
  x,
  y,
  score: x === null ? 0 : 0.95,
  scale: 7,
  fill: "white",
  change,
});

const track = (
  points: [number, number, number][],
  clicks: [number, number, number][] = [],
): CursorTrack => ({
  version: 1,
  size: 0.02,
  fill: "white",
  points,
  clicks,
});

describe("cursor track", () => {
  it("stores positions as fractions and finds a click where a still cursor sees the screen change", () => {
    const frames = [
      frame(0, 100, 50),
      frame(0.1, 200, 100),
      frame(0.2, 200, 100),
      frame(0.3, 200, 100, 0.2),
      frame(0.4, 200, 100, 0.2),
      frame(0.5, null, null),
    ];
    const t = buildTrack(frames, 400, 200, () => 20);
    expect(t?.points[0]).toEqual([0, 0.25, 0.25]);
    expect(t?.size).toBe(0.1);
    expect(t?.clicks).toEqual([[0.3, 0.5, 0.5]]);
  });

  it("finds a click that hides the cursor from the tracker for a moment", () => {
    const frames = [
      frame(0, 200, 100),
      frame(0.1, 200, 100),
      frame(0.2, null, null, 0.2),
      frame(0.3, 200, 100, 0.2),
      frame(0.7, null, null, 0.2),
    ];
    expect(detectClicks(frames, 400, 200)).toEqual([[0.2, 0.5, 0.5]]);
  });

  it("finds a click where the cursor leaves at once", () => {
    const frames = [
      frame(0, 200, 100),
      frame(0.1, 200, 100),
      frame(0.2, 210, 104, 0.2),
      frame(0.3, 260, 120),
    ];
    expect(detectClicks(frames, 400, 200)).toEqual([[0.2, 0.5, 0.5]]);
  });

  it("gives up on a recording where the cursor was hardly ever found", () => {
    const frames = Array.from({ length: 20 }, (_, i) => frame(i / 10, i === 3 ? 5 : null, 5));
    expect(buildTrack(frames, 100, 100, () => 10)).toBeNull();
  });

  it("follows the points smoothly and hides the cursor over gaps", () => {
    const t = track([
      [0, 0.1, 0.1],
      [0.1, 0.2, 0.1],
      [0.2, 0.3, 0.1],
      [1, 0.9, 0.9],
    ]);
    expect(cursorAt(t.points, 0.05)?.x).toBeCloseTo(0.15, 1);
    expect(cursorAt(t.points, 0.6)).toBeNull();
    expect(cursorAt(t.points, -1)).toBeNull();
    expect(cursorAt(t.points, 1.05)).toEqual({ x: 0.9, y: 0.9 });
  });

  it("smooths jitter without moving the ends of a stretch far", () => {
    const jitter = Array.from(
      { length: 20 },
      (_, i) => [i / 10, 0.5 + (i % 2 ? 0.01 : -0.01), 0.5] as [number, number, number],
    );
    const smooth = smoothPoints(jitter, 0.6);
    const spread = (pts: [number, number, number][]) =>
      Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1]));
    expect(spread(smooth.slice(3, -3))).toBeLessThan(spread(jitter) / 2);
  });

  it("highlights a click for a moment", () => {
    const t = track([[0, 0.5, 0.5]], [[1, 0.5, 0.5]]);
    expect(clickAt(t, 0.9)).toBeNull();
    expect(clickAt(t, 1.2)?.progress).toBeGreaterThan(0.3);
    expect(clickAt(t, 2)).toBeNull();
  });

  it("boxes the recorded cursor where it is between analysed frames", () => {
    const t = track([
      [0, 0.2, 0.2],
      [0.1, 0.3, 0.2],
    ]);
    const box = recordedCursorBox(t, 0.05, 16 / 9);
    expect(box?.x).toBeLessThan(0.25);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeGreaterThan(0.25 + 0.01);
    expect(box?.x).toBeGreaterThan(0.2);
    expect(recordedCursorBox(t, 5, 16 / 9)).toBeNull();
  });
});

describe("auto-zoom suggestions", () => {
  it("groups clicks close in time and place into one zoom", () => {
    const t = track(
      [],
      [
        [2, 0.2, 0.2],
        [3, 0.25, 0.22],
        [10, 0.8, 0.8],
      ],
    );
    const s = suggestZooms(t, 20);
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({ start: 1, end: 4.5, scale: 2 });
    expect(s[0]?.x).toBeCloseTo(0.225);
    expect(s[1]).toMatchObject({ start: 9, end: 11.5 });
  });

  it("meets in the middle when two zooms would overlap", () => {
    const s = suggestZooms(
      track(
        [],
        [
          [2, 0.1, 0.1],
          [3.5, 0.9, 0.9],
        ],
      ),
      20,
    );
    expect(s).toHaveLength(2);
    expect(s[0]?.end).toBe(s[1]?.start);
  });

  it("adds suggestions as zooms without covering the user's own", () => {
    const edit = {
      segments: [{ id: "a", start: 0, end: 20, speed: 1 }],
      zooms: [{ id: "mine", start: 0.5, end: 2, scale: 3, x: 0.5, y: 0.5 }],
      blurs: [],
    };
    const next = withSuggestedZooms(
      edit,
      [
        { start: 1, end: 3, scale: 2, x: 0.2, y: 0.2 },
        { start: 5, end: 7, scale: 2, x: 0.2, y: 0.4 },
      ],
      (x, y) => ({ x: x / 2 + 0.25, y: y / 2 + 0.25 }),
    );
    expect(next.zooms.map((z) => z.id === "mine" || z.start)).toEqual([true, 5]);
    expect(next.zooms[1]).toMatchObject({ x: 0.35, y: 0.45 });
  });
});
