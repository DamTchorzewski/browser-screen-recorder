import { z } from "zod";
import { blurSchema, parseBlurs } from "./blur";

/**
 * The cut of a project: which parts of the recording are kept, how fast each plays, and where the picture
 * zooms in. Every time here is in seconds of the source recording; the output time follows from the kept
 * segments and their speeds. Every operation is a pure function that returns a new edit, so undo is a list
 * of snapshots.
 */

/** Shortest segment or zoom the editor creates; shorter pieces are hard to see and to grab. */
export const MIN_LENGTH = 0.1;
/** Speeds offered for a segment. */
export const SPEEDS = [0.5, 1, 1.5, 2, 4] as const;
/** Zoom levels offered for a zoom. */
export const ZOOM_SCALES = [1.25, 1.5, 2, 2.5, 3] as const;
/** Seconds a zoom takes to move in and out, shortened for zooms shorter than twice this. */
export const ZOOM_RAMP = 0.6;
/** Length of a new zoom when there is room for it. */
export const NEW_ZOOM_LENGTH = 2;

const time = z.number().min(0);

export const segmentSchema = z
  .object({
    id: z.string().min(1),
    start: time,
    end: time,
    speed: z.number().min(0.25).max(8),
  })
  .refine((s) => s.end > s.start, "a segment ends after it starts");

export const zoomSchema = z
  .object({
    id: z.string().min(1),
    start: time,
    end: time,
    scale: z.number().min(1).max(4),
    /** The point to zoom into, as a fraction of the output frame (0.5, 0.5 is the middle). */
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    /** Added by Auto-zoom: the Auto-zoom switch removes these, its Scale sets their level. */
    auto: z.boolean().optional(),
  })
  .refine((s) => s.end > s.start, "a zoom ends after it starts");

/** Response steps of the Auto-zoom card: seconds a zoom takes to move in and out. */
export const ZOOM_RESPONSES = [
  { value: 0.3, label: "Snappy" },
  { value: 0.6, label: "Smooth" },
  { value: 1, label: "Gentle" },
] as const;

/** How zooms move: the Auto-zoom card. Missing on edits from before the second concept pass. */
export const autoZoomSchema = z.object({
  /** Level of the zooms Auto-zoom adds; null picks it from how far apart the clicks are. */
  scale: z.number().min(1).max(4).nullable(),
  /** Seconds a zoom takes to move in and out. */
  ramp: z.number().min(0.1).max(2),
  /** While zoomed in, the view follows the cursor instead of staying on its aim. */
  follow: z.boolean(),
});
export type AutoZoomOptions = z.infer<typeof autoZoomSchema>;
export const DEFAULT_AUTO_ZOOM: AutoZoomOptions = { scale: null, ramp: ZOOM_RAMP, follow: false };

export const editSchema = z.object({
  segments: z.array(segmentSchema).min(1),
  zooms: z.array(zoomSchema),
  /** Smart Blur regions (blur.ts); missing on edits from before M6. */
  blurs: z.array(blurSchema).default([]),
  autoZoom: autoZoomSchema.optional(),
});
/** The cut alone, so one broken blur region cannot throw the whole edit away. */
const cutSchema = editSchema.omit({ blurs: true, autoZoom: true });

export type Segment = z.infer<typeof segmentSchema>;
export type Zoom = z.infer<typeof zoomSchema>;
export type Edit = z.infer<typeof editSchema>;

export interface ZoomState {
  scale: number;
  x: number;
  y: number;
}

const NO_ZOOM: ZoomState = { scale: 1, x: 0.5, y: 0.5 };

function newId(): string {
  return crypto.randomUUID();
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The whole recording at normal speed, no zoom. */
export function defaultEdit(duration: number): Edit {
  return {
    segments: [{ id: newId(), start: 0, end: Math.max(duration, MIN_LENGTH), speed: 1 }],
    zooms: [],
    blurs: [],
  };
}

/**
 * A stored edit, or the default one when it is missing or no longer valid. Segments and zooms are sorted,
 * clipped to the recording and stripped of overlaps, so the rest of the app can rely on that order.
 */
export function parseEdit(value: unknown, duration: number): Edit {
  const parsed = cutSchema.safeParse(value);
  if (!parsed.success) return defaultEdit(duration);
  const segments = clipSorted(parsed.data.segments, duration);
  if (segments.length === 0) return defaultEdit(duration);
  const blurs = parseBlurs((value as { blurs?: unknown }).blurs, duration);
  const options = autoZoomSchema.safeParse((value as { autoZoom?: unknown }).autoZoom);
  return {
    segments,
    zooms: clipSorted(parsed.data.zooms, duration),
    blurs,
    ...(options.success ? { autoZoom: options.data } : {}),
  };
}

function clipSorted<T extends { start: number; end: number }>(items: T[], duration: number): T[] {
  const out: T[] = [];
  for (const item of [...items].sort((a, b) => a.start - b.start)) {
    const start = Math.max(item.start, out.at(-1)?.end ?? 0);
    const end = Math.min(item.end, duration);
    if (end - start >= MIN_LENGTH - 1e-9) out.push({ ...item, start, end });
  }
  return out;
}

/** The first kept segment; an edit always has one. */
export function firstSegment(edit: Edit): Segment {
  const s = edit.segments[0];
  if (!s) throw new Error("An edit keeps at least one segment.");
  return s;
}

/** The last kept segment. */
export function lastSegment(edit: Edit): Segment {
  const s = edit.segments.at(-1);
  if (!s) throw new Error("An edit keeps at least one segment.");
  return s;
}

/** Length of the edited video in seconds. */
export function outputDuration(edit: Edit): number {
  return edit.segments.reduce((sum, s) => sum + (s.end - s.start) / s.speed, 0);
}

/** Where a source time lands in the output, or null when it is cut out. */
export function sourceToOutput(edit: Edit, source: number): number | null {
  let out = 0;
  for (const s of edit.segments) {
    if (source < s.start) return null;
    if (source <= s.end) return out + (source - s.start) / s.speed;
    out += (s.end - s.start) / s.speed;
  }
  return null;
}

/** The source time shown at an output time, and the segment that plays it. Clamped to the ends. */
export function outputToSource(edit: Edit, output: number): { source: number; segment: Segment } {
  let left = Math.max(0, output);
  for (const s of edit.segments) {
    const length = (s.end - s.start) / s.speed;
    if (left < length) return { source: s.start + left * s.speed, segment: s };
    left -= length;
  }
  const last = lastSegment(edit);
  return { source: last.end, segment: last };
}

/** The segment that contains a source time. */
export function segmentAt(edit: Edit, source: number): Segment | undefined {
  return edit.segments.find((s) => source >= s.start && source < s.end);
}

/**
 * Where playback continues from a source time: the same time inside a kept segment, the start of the next
 * segment inside a cut, or null after the last segment.
 */
export function playableFrom(
  edit: Edit,
  source: number,
): { source: number; segment: Segment } | null {
  for (const s of edit.segments) {
    if (source < s.start) return { source: s.start, segment: s };
    if (source < s.end - 1e-3) return { source, segment: s };
  }
  return null;
}

/** Splits the segment under a source time in two; nothing happens too close to an edge. */
export function splitAt(edit: Edit, source: number): Edit {
  const index = edit.segments.findIndex((s) => source > s.start && source < s.end);
  const s = edit.segments[index];
  if (!s) return edit;
  if (source - s.start < MIN_LENGTH || s.end - source < MIN_LENGTH) return edit;
  const segments = [...edit.segments];
  segments.splice(index, 1, { ...s, end: source }, { ...s, id: newId(), start: source });
  return { ...edit, segments };
}

/** Cuts a segment out. The last segment stays: an edit always keeps something. */
export function removeSegment(edit: Edit, id: string): Edit {
  if (edit.segments.length <= 1) return edit;
  const segments = edit.segments.filter((s) => s.id !== id);
  return segments.length === edit.segments.length ? edit : { ...edit, segments };
}

/** Moves one edge of a segment, within its neighbours and the recording, keeping it at least MIN_LENGTH long. */
export function trimSegment(
  edit: Edit,
  id: string,
  edge: "start" | "end",
  source: number,
  duration: number,
): Edit {
  const index = edit.segments.findIndex((s) => s.id === id);
  const s = edit.segments[index];
  if (!s) return edit;
  const segments = [...edit.segments];
  if (edge === "start") {
    const lo = edit.segments[index - 1]?.end ?? 0;
    segments[index] = { ...s, start: clamp(source, lo, s.end - MIN_LENGTH) };
  } else {
    const hi = edit.segments[index + 1]?.start ?? duration;
    segments[index] = { ...s, end: clamp(source, s.start + MIN_LENGTH, hi) };
  }
  return { ...edit, segments };
}

export function setSpeed(edit: Edit, id: string, speed: number): Edit {
  return {
    ...edit,
    segments: edit.segments.map((s) => (s.id === id ? { ...s, speed: clamp(speed, 0.25, 8) } : s)),
  };
}

/**
 * Adds a zoom starting at a source time, as long as NEW_ZOOM_LENGTH or up to the next zoom. Returns the
 * same edit when there is no room (inside another zoom, or right before one).
 */
export function addZoom(edit: Edit, source: number, duration: number): Edit {
  const start = clamp(source, 0, duration);
  if (edit.zooms.some((z) => start >= z.start && start < z.end)) return edit;
  const next = edit.zooms.find((z) => z.start > start)?.start ?? duration;
  let end = Math.min(start + NEW_ZOOM_LENGTH, next);
  let from = start;
  // Near the end of the recording, grow backwards instead.
  if (end - from < NEW_ZOOM_LENGTH && next === duration) {
    const previous = edit.zooms.filter((z) => z.end <= start).at(-1)?.end ?? 0;
    from = Math.max(previous, end - NEW_ZOOM_LENGTH);
  }
  if (end - from < MIN_LENGTH) return edit;
  end = Math.min(end, duration);
  const zoom: Zoom = { id: newId(), start: from, end, scale: 2, x: 0.5, y: 0.5 };
  return { ...edit, zooms: [...edit.zooms, zoom].sort((a, b) => a.start - b.start) };
}

/** Changes a zoom; times are kept between its neighbours and at least MIN_LENGTH apart. */
export function updateZoom(
  edit: Edit,
  id: string,
  patch: Partial<Omit<Zoom, "id">>,
  duration: number,
): Edit {
  const index = edit.zooms.findIndex((z) => z.id === id);
  const current = edit.zooms[index];
  if (!current) return edit;
  const z = { ...current, ...patch };
  const lo = edit.zooms[index - 1]?.end ?? 0;
  const hi = edit.zooms[index + 1]?.start ?? duration;
  if (patch.start !== undefined) z.start = clamp(z.start, lo, z.end - MIN_LENGTH);
  if (patch.end !== undefined) z.end = clamp(z.end, z.start + MIN_LENGTH, hi);
  z.scale = clamp(z.scale, 1, 4);
  z.x = clamp(z.x, 0, 1);
  z.y = clamp(z.y, 0, 1);
  const zooms = [...edit.zooms];
  zooms[index] = z;
  return { ...edit, zooms };
}

export function removeZoom(edit: Edit, id: string): Edit {
  return { ...edit, zooms: edit.zooms.filter((z) => z.id !== id) };
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/**
 * The zoom at a source time: eases in at the start of a zoom and out at its end. Between two zooms that
 * touch, the picture moves straight from one target to the next instead of zooming out in between.
 */
export function zoomAt(edit: Edit, source: number): ZoomState {
  const index = edit.zooms.findIndex((z) => source >= z.start && source < z.end);
  const z = edit.zooms[index];
  if (!z) return NO_ZOOM;
  const ramp = Math.min(autoZoomOf(edit).ramp, (z.end - z.start) / 2);
  const target: ZoomState = { scale: z.scale, x: z.x, y: z.y };
  const prev = edit.zooms[index - 1];
  const next = edit.zooms[index + 1];
  const into = source - z.start;
  const outOf = z.end - source;
  if (into < ramp) {
    const from = prev && Math.abs(prev.end - z.start) < 1e-6 ? prev : NO_ZOOM;
    return mixZoom(from, target, easeInOutCubic(into / ramp));
  }
  if (outOf < ramp && !(next && Math.abs(next.start - z.end) < 1e-6)) {
    return mixZoom(target, NO_ZOOM, easeInOutCubic(1 - outOf / ramp));
  }
  return target;
}

/** The Auto-zoom options of an edit, with the defaults filled in. */
export function autoZoomOf(edit: Edit): AutoZoomOptions {
  return edit.autoZoom ?? DEFAULT_AUTO_ZOOM;
}

/** Changes the Auto-zoom options; a new scale also sets the level of every zoom Auto-zoom added. */
export function setAutoZoom(edit: Edit, patch: Partial<AutoZoomOptions>): Edit {
  const next = { ...autoZoomOf(edit), ...patch };
  next.ramp = clamp(next.ramp, 0.1, 2);
  if (next.scale !== null) next.scale = clamp(next.scale, 1, 4);
  const scale = next.scale;
  const zooms =
    patch.scale !== undefined && scale !== null
      ? edit.zooms.map((z) => (z.auto ? { ...z, scale } : z))
      : edit.zooms;
  return { ...edit, zooms, autoZoom: next };
}

/** Removes the zooms Auto-zoom added; the ones made by hand stay. */
export function removeAutoZooms(edit: Edit): Edit {
  const zooms = edit.zooms.filter((z) => !z.auto);
  return zooms.length === edit.zooms.length ? edit : { ...edit, zooms };
}

/**
 * Follows a point while zoomed in: the zoom keeps its scale and ramps, but looks at `focus` (a point of the
 * output frame) instead of its own aim, as much as it is zoomed in.
 */
export function followFocus(state: ZoomState, focus: { x: number; y: number } | null): ZoomState {
  if (!focus || state.scale <= 1) return state;
  return { ...state, x: clamp(focus.x, 0, 1), y: clamp(focus.y, 0, 1) };
}

/**
 * The zoom level along the recording, for drawing the curve on the timeline: `samples` evenly spaced values
 * from 0 to `duration`, plus the keys where a zoom has finished moving in or starts moving out.
 */
export function zoomCurve(
  edit: Edit,
  duration: number,
  samples: number,
): { points: { t: number; scale: number }[]; keys: { t: number; scale: number }[] } {
  const points: { t: number; scale: number }[] = [];
  const n = Math.max(2, Math.floor(samples));
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * duration;
    points.push({ t, scale: zoomAt(edit, Math.min(t, duration - 1e-6)).scale });
  }
  const keys: { t: number; scale: number }[] = [];
  const rampOf = autoZoomOf(edit).ramp;
  for (const z of edit.zooms) {
    const ramp = Math.min(rampOf, (z.end - z.start) / 2);
    keys.push({ t: z.start, scale: zoomAt(edit, Math.max(0, z.start - 1e-6)).scale });
    keys.push({ t: z.start + ramp, scale: z.scale });
    keys.push({ t: z.end - ramp, scale: z.scale });
    keys.push({ t: z.end, scale: zoomAt(edit, Math.min(duration - 1e-6, z.end)).scale });
  }
  return { points, keys };
}

function mixZoom(a: ZoomState, b: ZoomState, t: number): ZoomState {
  return {
    scale: a.scale + (b.scale - a.scale) * t,
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

/**
 * The zoom as a view rectangle of the output frame, in fractions: the zoomed picture shows this part of
 * the unzoomed one. The focus point is pushed inwards so the view never leaves the frame.
 */
export function zoomView(state: ZoomState): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const size = 1 / Math.max(1, state.scale);
  const x = clamp(state.x - size / 2, 0, 1 - size);
  const y = clamp(state.y - size / 2, 0, 1 - size);
  return { x, y, width: size, height: size };
}
