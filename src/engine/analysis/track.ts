import { z } from "zod";
import type { TrackerFrame } from "./tracker";

/**
 * The cursor of a recording as the tracker found it: where it was in every analysed frame and where it
 * clicked. Positions are fractions of the recording's frame (0..1), so they do not depend on the size the
 * frames were analysed at. Stored with the project; the compositor draws the smoothed cursor and the click
 * highlights from it.
 */

const point = z.tuple([z.number().min(0), z.number(), z.number()]);

export const cursorTrackSchema = z.object({
  version: z.literal(1),
  /** Height of the arrow as a fraction of the frame height. */
  size: z.number().positive().max(0.5),
  fill: z.enum(["white", "black"]),
  /** [seconds, x, y] of every frame the cursor was found in, in time order. */
  points: z.array(point),
  /** [seconds, x, y] of every click. */
  clicks: z.array(point),
});
export type CursorTrack = z.infer<typeof cursorTrackSchema>;

/** A still cursor moves less than this many analysed pixels between two frames. */
const STILL = 1.5;
/** Share of changed pixels around the cursor that reads as a click (a button lighting up, a menu opening). */
const CLICK_CHANGE = 0.03;
/** Seconds a lost cursor is taken to be where it was last seen, for clicks. */
const HELD = 0.3;
/** Two clicks closer than this are one. */
const CLICK_GAP = 0.4;
/** A gap in the points longer than this hides the cursor (it left the screen). */
export const HIDE_AFTER = 0.3;

/**
 * Clicks, from the tracker's frames: the cursor holds still and, at that moment, the screen around it
 * changes. That is what a click looks like from the pixels alone; a key press under a still cursor looks the
 * same and is a fine place to zoom too.
 */
export function detectClicks(
  frames: TrackerFrame[],
  width: number,
  height: number,
): [number, number, number][] {
  const clicks: [number, number, number][] = [];
  // Where the cursor is in each frame. What a click does under the cursor (a button lights up, a menu
  // opens) can hide it from the tracker for a frame or two: it is still where it was last seen.
  let seen: TrackerFrame | null = null;
  const at = frames.map((f) => {
    if (f.x !== null && f.y !== null) seen = f;
    else if (seen && f.t - seen.t > HELD) seen = null;
    return seen ? { x: seen.x ?? 0, y: seen.y ?? 0 } : null;
  });
  // The cursor holds still at the change, or held still up to the frame before it and is already leaving
  // (people click and move on at once). The click is where it held still.
  const still = (a: { x: number; y: number } | null, b: { x: number; y: number } | null) =>
    !!a && !!b && Math.hypot(a.x - b.x, a.y - b.y) <= STILL;
  for (let i = 1; i < frames.length; i++) {
    const f = frames[i];
    const p = frames[i - 1];
    if (!f || !p || f.change < CLICK_CHANGE || p.change >= CLICK_CHANGE) continue;
    const pa = at[i - 1] ?? null;
    const held = still(at[i] ?? null, pa) || still(pa, at[i - 2] ?? null) ? pa : null;
    if (!held) continue;
    const last = clicks.at(-1);
    if (last && f.t - last[0] < CLICK_GAP) continue;
    clicks.push([f.t, held.x / width, held.y / height]);
  }
  return clicks;
}

/** Builds the stored track from the tracker's frames. Null when the cursor was found too rarely to use. */
export function buildTrack(
  frames: TrackerFrame[],
  width: number,
  height: number,
  cursorHeight: (scale: number) => number,
): CursorTrack | null {
  const found = frames.filter((f) => f.x !== null && f.y !== null);
  if (found.length < Math.max(3, frames.length * 0.2)) return null;
  const scales = found.map((f) => f.scale).sort((a, b) => a - b);
  const scale = scales[Math.floor(scales.length / 2)] ?? 0;
  const black = found.filter((f) => f.fill === "black").length;
  return {
    version: 1,
    size: cursorHeight(scale) / height,
    fill: black > found.length / 2 ? "black" : "white",
    points: found.map((f) => [f.t, (f.x ?? 0) / width, (f.y ?? 0) / height]),
    clicks: detectClicks(frames, width, height),
  };
}

/** Index of the last point at or before t (−1 when t is before the first). */
function indexAt(points: CursorTrack["points"], t: number): number {
  let lo = 0;
  let hi = points.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if ((points[mid]?.[0] ?? 0) <= t) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

/**
 * The points smoothed forwards and backwards (no lag), separately for every stretch without a gap. The
 * tracker's points jitter by a pixel and follow the frame rate; this is the glide of the drawn cursor.
 */
export function smoothPoints(points: CursorTrack["points"], strength = 0.5): CursorTrack["points"] {
  if (strength <= 0 || points.length < 3) return points;
  const a = 1 - Math.min(0.9, strength);
  const out = points.map((p) => [...p] as [number, number, number]);
  let start = 0;
  for (let i = 1; i <= out.length; i++) {
    const gap = i === out.length || (out[i]?.[0] ?? 0) - (out[i - 1]?.[0] ?? 0) > HIDE_AFTER;
    if (!gap) continue;
    for (const axis of [1, 2] as const) {
      for (let k = start + 1; k < i; k++) {
        const p = out[k];
        const q = out[k - 1];
        if (p && q) p[axis] = q[axis] + a * (p[axis] - q[axis]);
      }
      for (let k = i - 2; k >= start; k--) {
        const p = out[k];
        const q = out[k + 1];
        if (p && q) p[axis] = q[axis] + a * (p[axis] - q[axis]);
      }
    }
    start = i;
  }
  return out;
}

/** Catmull-Rom through four values. */
function spline(p0: number, p1: number, p2: number, p3: number, u: number): number {
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u)
  );
}

/**
 * Where the cursor is at a time: a smooth curve through the (smoothed) points, or null where it was not
 * found (off screen, or lost).
 */
export function cursorAt(
  points: CursorTrack["points"],
  t: number,
): { x: number; y: number } | null {
  const i = indexAt(points, t);
  const p1 = points[i];
  const p2 = points[i + 1];
  if (!p1) return null;
  if (!p2 || p2[0] - p1[0] > HIDE_AFTER) {
    return t - p1[0] <= HIDE_AFTER / 2 ? { x: p1[1], y: p1[2] } : null;
  }
  const p0 = points[i - 1] && p1[0] - (points[i - 1]?.[0] ?? 0) <= HIDE_AFTER ? points[i - 1] : p1;
  const p3 = points[i + 2] && (points[i + 2]?.[0] ?? 0) - p2[0] <= HIDE_AFTER ? points[i + 2] : p2;
  const u = (t - p1[0]) / (p2[0] - p1[0] || 1);
  return {
    x: spline(p0?.[1] ?? p1[1], p1[1], p2[1], p3?.[1] ?? p2[1], u),
    y: spline(p0?.[2] ?? p1[2], p1[2], p2[2], p3?.[2] ?? p2[2], u),
  };
}

/**
 * The box (fractions of the frame) that holds the recorded cursor at a time: where it was in the analysed
 * frames around t, so the compositor can paint it out before drawing the smooth one.
 */
export function recordedCursorBox(
  track: CursorTrack,
  t: number,
  aspect: number,
): { x: number; y: number; width: number; height: number } | null {
  const i = indexAt(track.points, t);
  const a = track.points[i];
  const b = track.points[i + 1];
  const nearA = !!a && t - a[0] <= HIDE_AFTER;
  const nearB = !!b && b[0] - t <= HIDE_AFTER;
  if (!nearA && !nearB) return null;
  // Where the recorded cursor is between the two analysed frames (moving straight), with a margin that
  // grows with its speed: the frames in between are not analysed, so it may be off the line a little.
  let x: number;
  let y: number;
  let step = 0;
  if (a && b && nearA && nearB) {
    const k = (t - a[0]) / (b[0] - a[0] || 1);
    x = a[1] + (b[1] - a[1]) * k;
    y = a[2] + (b[2] - a[2]) * k;
    step = Math.hypot((b[1] - a[1]) * aspect, b[2] - a[2]);
  } else {
    const p = nearA ? a : b;
    x = p?.[1] ?? 0;
    y = p?.[2] ?? 0;
  }
  const h = track.size * 1.1;
  const w = (h * 0.65) / aspect;
  const margin = Math.min(h, step * 0.25);
  const x0 = x - w * 0.15 - margin / aspect;
  const y0 = y - h * 0.08 - margin;
  return { x: x0, y: y0, width: w * 1.15 + (2 * margin) / aspect, height: h * 1.08 + 2 * margin };
}

/** A cursor resting longer than this many seconds is hidden when the style asks for it. */
export const IDLE_HIDE = 1.5;
/** Movement below this (fraction of the frame height) is a resting hand, not a move. */
const IDLE_MOVE = 0.004;

/**
 * Seconds the cursor has rested at a time: since the last analysed point that moved away from it. Zero while it
 * moves, and when it is not found.
 */
export function restingFor(points: CursorTrack["points"], t: number): number {
  const i = indexAt(points, t);
  const p = points[i];
  if (!p || p[0] > t) return 0;
  let since = p[0];
  for (let k = i - 1; k >= 0; k--) {
    const q = points[k];
    if (!q || Math.hypot(q[1] - p[1], q[2] - p[2]) > IDLE_MOVE || since - q[0] > HIDE_AFTER) break;
    since = q[0];
  }
  return t - since;
}

/** Seconds a click highlight lasts. */
export const CLICK_DURATION = 0.45;

/** The click being highlighted at a time, with how far along its animation is (0..1). */
export function clickAt(
  track: CursorTrack,
  t: number,
): { x: number; y: number; progress: number } | null {
  for (let i = track.clicks.length - 1; i >= 0; i--) {
    const c = track.clicks[i];
    if (!c || c[0] > t) continue;
    const age = t - c[0];
    return age < CLICK_DURATION ? { x: c[1], y: c[2], progress: age / CLICK_DURATION } : null;
  }
  return null;
}
