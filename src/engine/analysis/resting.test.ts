import { describe, expect, it } from "vitest";
import { defaultStyle } from "../compositor/style";
import { CursorFrames } from "./cursor-frame";
import { IDLE_HIDE, restingFor, type CursorTrack } from "./track";

/** A cursor that moves for one second, then rests at (0.5, 0.5) until 5 s. */
const points: CursorTrack["points"] = Array.from({ length: 51 }, (_, i) => {
  const t = i / 10;
  return t <= 1 ? [t, 0.2 + 0.3 * t, 0.5] : [t, 0.5, 0.5];
});
const track: CursorTrack = {
  version: 1,
  size: 0.03,
  fill: "white",
  points,
  clicks: [[3, 0.5, 0.5]],
};

describe("a resting cursor", () => {
  it("counts the seconds since it last moved", () => {
    expect(restingFor(points, 0.5)).toBeCloseTo(0, 5);
    expect(restingFor(points, 3)).toBeCloseTo(2, 5);
    expect(restingFor([], 3)).toBe(0);
  });

  it("is hidden after a while when the style asks, and shown again for a click", () => {
    const frames = new CursorFrames(16 / 9);
    const style = defaultStyle().cursor;
    expect(style.hideIdle).toBe(true);
    expect(frames.at(track, style, 1 + IDLE_HIDE - 0.2)?.at).not.toBeNull();
    expect(frames.at(track, style, 2.8)?.at).toBeNull();
    expect(frames.at(track, style, 2.8)?.hide).not.toBeNull();
    expect(frames.at(track, style, 3.1)?.at).not.toBeNull();
    expect(frames.at(track, { ...style, hideIdle: false }, 4.5)?.at).not.toBeNull();
  });
});
