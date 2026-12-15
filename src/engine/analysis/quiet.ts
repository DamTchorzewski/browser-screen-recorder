import { MIN_LENGTH, type Edit, type Segment } from "../timeline/edit";

/**
 * Cut quiet parts: the stretches of a recording where nothing moves on the screen and nothing is heard (the
 * presenter reading, a page loading, a pause to think). They are found from two measures sampled every `step`
 * seconds, the share of the screen that changed since the previous sample and the loudness of the sound, and
 * proposed as cuts: applied in one undo step, every one visible (hatched) on the timeline and brought back by
 * trimming. Pure functions, unit-tested.
 */

/** Seconds between two activity samples. */
export const ACTIVITY_STEP = 0.2;
/** A pixel counts as changed when its brightness moves by more than this (0-255). */
const PIXEL_DELTA = 12;
/** A sample is still when less than this share of the screen changed (a blinking caret is about 0.0005). */
export const MOTION_FLOOR = 0.002;
/** Sound below this RMS level (about -40 dBFS) is silence: room tone, a fan, a quiet breath. */
export const SILENCE_RMS = 0.01;
/** Quiet stretches shorter than this are pacing, not dead time, and are kept. */
export const MIN_QUIET = 2;
/** Seconds kept at each edge of a cut, so speech and motion never start or stop abruptly. */
export const QUIET_PAD = 0.3;

export interface Span {
  start: number;
  end: number;
}

/** The share of pixels whose brightness changed between two grey frames of the same size. */
export function motionBetween(previous: Uint8Array, current: Uint8Array): number {
  const n = Math.min(previous.length, current.length);
  if (n === 0) return 0;
  let changed = 0;
  for (let i = 0; i < n; i++) {
    if (Math.abs((current[i] ?? 0) - (previous[i] ?? 0)) > PIXEL_DELTA) changed += 1;
  }
  return changed / n;
}

/** Grey levels of an RGBA image (Rec. 601 weights), for motionBetween. */
export function toGrey(rgba: Uint8ClampedArray | Uint8Array): Uint8Array {
  const out = new Uint8Array(rgba.length / 4);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) {
    out[j] = ((rgba[i] ?? 0) * 77 + (rgba[i + 1] ?? 0) * 150 + (rgba[i + 2] ?? 0) * 29) >> 8;
  }
  return out;
}

/** Root mean square of PCM samples in -1..1. */
export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const v of samples) sum += v * v;
  return Math.sqrt(sum / samples.length);
}

/**
 * The quiet stretches: runs of samples that are still and, when there is sound, silent, at least MIN_QUIET
 * long, shrunk by QUIET_PAD at each edge (not at the very start and end of the recording, where nothing
 * needs a lead-in). `motion[i]` and `sound[i]` describe the time from i·step to (i+1)·step.
 */
export function findQuietSpans(
  motion: number[],
  sound: number[] | null,
  duration: number,
  step = ACTIVITY_STEP,
): Span[] {
  const spans: Span[] = [];
  let runStart: number | null = null;
  const close = (endIndex: number) => {
    if (runStart === null) return;
    const start = runStart * step;
    const end = Math.min(duration, endIndex * step);
    runStart = null;
    if (end - start < MIN_QUIET) return;
    const s = start <= 0 ? 0 : start + QUIET_PAD;
    const e = end >= duration - 1e-6 ? duration : end - QUIET_PAD;
    if (e - s >= MIN_LENGTH) spans.push({ start: s, end: e });
  };
  for (let i = 0; i < motion.length; i++) {
    const still = (motion[i] ?? 1) < MOTION_FLOOR;
    const silent = sound === null || (sound[i] ?? 0) < SILENCE_RMS;
    if (still && silent) runStart ??= i;
    else close(i);
  }
  close(motion.length);
  return spans;
}

/**
 * The edit with the quiet spans cut out of its kept segments; a segment split by a cut keeps its speed. What
 * is already cut stays cut, and the edit always keeps something: if the spans would remove everything, the
 * edit comes back unchanged.
 */
export function withQuietCut(
  edit: Edit,
  spans: Span[],
): { edit: Edit; removed: number; cuts: number } {
  const segments: Segment[] = [];
  let removed = 0;
  const used = new Set<number>();
  for (const segment of edit.segments) {
    let pieces: Segment[] = [segment];
    for (const [index, span] of spans.entries()) {
      const next: Segment[] = [];
      for (const p of pieces) {
        const a = Math.max(p.start, span.start);
        const b = Math.min(p.end, span.end);
        if (b - a < MIN_LENGTH) {
          next.push(p);
          continue;
        }
        removed += (b - a) / p.speed;
        used.add(index);
        const keepsLeft = a - p.start >= MIN_LENGTH;
        if (keepsLeft) next.push({ ...p, end: a });
        if (p.end - b >= MIN_LENGTH)
          next.push({ ...p, id: keepsLeft ? crypto.randomUUID() : p.id, start: b });
      }
      pieces = next;
    }
    segments.push(...pieces);
  }
  if (segments.length === 0 || used.size === 0) return { edit, removed: 0, cuts: 0 };
  return { edit: { ...edit, segments }, removed, cuts: used.size };
}
