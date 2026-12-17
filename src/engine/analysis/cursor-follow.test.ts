import { describe, expect, it } from "vitest";
import { CursorFrames } from "./cursor-frame";
import type { CursorTrack } from "./track";

/** The cursor sits left for a second, jumps right and stays there. */
const points: CursorTrack["points"] = [];
for (let i = 0; i <= 60; i++) {
  const t = i / 20;
  points.push([t, t < 1 ? 0.2 : 0.8, 0.5]);
}
const track: CursorTrack = { version: 1, size: 0.03, fill: "white", points, clicks: [] };

describe("cursor follow focus", () => {
  it("is null without a cursor", () => {
    expect(new CursorFrames(16 / 9).focus(undefined, 1)).toBeNull();
  });

  it("drifts towards a jump instead of snapping, then settles on it", () => {
    const frames = new CursorFrames(16 / 9);
    const just = frames.focus(track, 1.05);
    const late = frames.focus(track, 2.9);
    expect(just?.x).toBeGreaterThan(0.2);
    expect(just?.x).toBeLessThan(0.75);
    expect(late?.x).toBeCloseTo(0.8, 1);
    expect(late?.y).toBeCloseTo(0.5, 5);
  });
});
