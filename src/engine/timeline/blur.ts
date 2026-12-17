import { z } from "zod";
import type { Edit } from "./edit";

/**
 * Smart Blur: regions of the recording to blur or pixelate for a stretch of time. A region is a box in
 * fractions of the recording's frame. A still region has one key; a tracked one has a key every tenth of a
 * second, found by following the content (engine/analysis/box-tracker.ts), and the box glides between them.
 * Times are seconds of the source, like the rest of the edit.
 */

/** Regions the compositor draws at the same moment; more are ignored (the oldest first win). */
export const MAX_BLURS = 8;
/** Length of a new region when there is room for it. */
export const NEW_BLUR_LENGTH = 3;
/** Smallest side of a region, as a fraction of the frame. */
export const MIN_BLUR_SIDE = 0.01;
export const BLUR_MODES = ["blur", "pixelate"] as const;
export type BlurMode = (typeof BLUR_MODES)[number];

const fraction = z.number().min(0).max(1);

export const blurKeySchema = z.object({
  t: z.number().min(0),
  x: fraction,
  y: fraction,
  width: fraction,
  height: fraction,
});

export const blurSchema = z
  .object({
    id: z.string().min(1),
    start: z.number().min(0),
    end: z.number().min(0),
    mode: z.enum(BLUR_MODES),
    /** 0 a light blur or small cells, 1 nothing readable at all. */
    strength: fraction,
    /** Sorted by time; one key is a still box. */
    keys: z.array(blurKeySchema).min(1),
    /** True when the keys came from the tracker. */
    tracked: z.boolean(),
    /** Watermark redact: a still box over the whole recording, kept to the full length. */
    watermark: z.boolean().optional(),
  })
  .refine((b) => b.end > b.start, "a region ends after it starts");

export type BlurKey = z.infer<typeof blurKeySchema>;
export type Blur = z.infer<typeof blurSchema>;
export interface BlurBox {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** What the compositor needs for one region at one moment. */
export interface BlurState extends BlurBox {
  mode: BlurMode;
  strength: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A box kept inside the frame and at least MIN_BLUR_SIDE on each side. */
export function clampBox(box: BlurBox): BlurBox {
  const width = clamp(box.width, MIN_BLUR_SIDE, 1);
  const height = clamp(box.height, MIN_BLUR_SIDE, 1);
  return {
    x: clamp(box.x, 0, 1 - width),
    y: clamp(box.y, 0, 1 - height),
    width,
    height,
  };
}

/** The box of a region at a source time: between two keys it moves in a straight line. */
export function blurBoxAt(blur: Blur, t: number): BlurBox {
  const keys = blur.keys;
  const first = keys[0];
  if (!first) return { x: 0.35, y: 0.35, width: 0.3, height: 0.3 };
  if (keys.length === 1 || t <= first.t) return pickBox(first);
  // Binary search for the last key at or before t.
  let lo = 0;
  let hi = keys.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((keys[mid]?.t ?? 0) <= t) lo = mid;
    else hi = mid - 1;
  }
  const a = keys[lo] ?? first;
  const b = keys[lo + 1];
  if (!b) return pickBox(a);
  const f = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    width: a.width + (b.width - a.width) * f,
    height: a.height + (b.height - a.height) * f,
  };
}

function pickBox(k: BlurBox): BlurBox {
  return { x: k.x, y: k.y, width: k.width, height: k.height };
}

/** The regions to draw at a source time, at most MAX_BLURS. */
export function blursAt(edit: Edit, t: number): BlurState[] {
  const out: BlurState[] = [];
  for (const b of edit.blurs) {
    if (t < b.start || t >= b.end) continue;
    out.push({ ...blurBoxAt(b, t), mode: b.mode, strength: b.strength });
    if (out.length === MAX_BLURS) break;
  }
  return out;
}

function newId(): string {
  return crypto.randomUUID();
}

/**
 * Adds a still region from a source time, NEW_BLUR_LENGTH long (shorter at the end of the recording), over
 * `box` or a box in the middle of the frame. Regions may overlap in time: two secrets can be on screen at once.
 */
export function addBlur(
  edit: Edit,
  source: number,
  duration: number,
  box: BlurBox = { x: 0.35, y: 0.4, width: 0.3, height: 0.2 },
): { edit: Edit; id: string } {
  const end = Math.min(duration, source + NEW_BLUR_LENGTH);
  const start = Math.max(0, Math.min(source, end - NEW_BLUR_LENGTH));
  const id = newId();
  const blur: Blur = {
    id,
    start,
    end: Math.max(end, start + 0.1),
    mode: "blur",
    strength: 0.7,
    keys: [{ t: start, ...clampBox(box) }],
    tracked: false,
  };
  const blurs = [...edit.blurs, blur].sort((a, b) => a.start - b.start);
  return { edit: { ...edit, blurs }, id };
}

/** Changes the time, mode or strength of a region. */
export function updateBlur(
  edit: Edit,
  id: string,
  patch: Partial<Pick<Blur, "start" | "end" | "mode" | "strength">>,
  duration: number,
): Edit {
  const current = edit.blurs.find((b) => b.id === id);
  if (!current) return edit;
  const b = { ...current, ...patch };
  if (patch.start !== undefined) b.start = clamp(b.start, 0, b.end - 0.1);
  if (patch.end !== undefined) b.end = clamp(b.end, b.start + 0.1, duration);
  b.strength = clamp(b.strength, 0, 1);
  const blurs = edit.blurs.map((x) => (x.id === id ? b : x)).sort((a, c) => a.start - c.start);
  return { ...edit, blurs };
}

/**
 * Moves or resizes a region so that at source time `t` it covers `box`. A still region takes the box (and `t`
 * as the moment it was placed); a tracked one keeps its path, shifted by the same amount and scaled.
 */
export function moveBlur(edit: Edit, id: string, t: number, box: BlurBox): Edit {
  const current = edit.blurs.find((b) => b.id === id);
  if (!current) return edit;
  const target = clampBox(box);
  let keys: BlurKey[];
  if (current.keys.length === 1) {
    // The key remembers when the box was placed: tracking starts from that frame.
    keys = [{ t: clamp(t, current.start, current.end), ...target }];
  } else {
    const now = blurBoxAt(current, t);
    const dx = target.x + target.width / 2 - (now.x + now.width / 2);
    const dy = target.y + target.height / 2 - (now.y + now.height / 2);
    const sx = target.width / Math.max(1e-6, now.width);
    const sy = target.height / Math.max(1e-6, now.height);
    keys = current.keys.map((k) => {
      const width = k.width * sx;
      const height = k.height * sy;
      return {
        t: k.t,
        ...clampBox({
          x: k.x + k.width / 2 + dx - width / 2,
          y: k.y + k.height / 2 + dy - height / 2,
          width,
          height,
        }),
      };
    });
  }
  return { ...edit, blurs: edit.blurs.map((b) => (b.id === id ? { ...b, keys } : b)) };
}

/** Replaces the path of a region with the tracker's keys (sorted, inside the region's time). */
export function setBlurTrack(edit: Edit, id: string, keys: BlurKey[]): Edit {
  const current = edit.blurs.find((b) => b.id === id);
  if (!current || keys.length === 0) return edit;
  const sorted = [...keys]
    .sort((a, b) => a.t - b.t)
    .map((k) => ({ t: Math.max(0, k.t), ...clampBox(k) }));
  return {
    ...edit,
    blurs: edit.blurs.map((b) => (b.id === id ? { ...b, keys: sorted, tracked: true } : b)),
  };
}

/** Where Watermark redact puts its box first: the bottom right corner, where logos usually sit. */
export const WATERMARK_BOX: BlurBox = { x: 0.8, y: 0.86, width: 0.17, height: 0.1 };

/** The Watermark redact region of an edit, if it has one. */
export function watermarkOf(edit: Edit): Blur | undefined {
  return edit.blurs.find((b) => b.watermark);
}

/**
 * Turns Watermark redact on or off: a still blur over the whole recording (a logo, a channel badge, a name in a
 * corner). It is an ordinary region otherwise: move it on the stage, change its effect and strength.
 */
export function setWatermark(
  edit: Edit,
  on: boolean,
  duration: number,
): { edit: Edit; id: string | null } {
  const current = watermarkOf(edit);
  if (!on) return { edit: current ? removeBlur(edit, current.id) : edit, id: null };
  if (current) return { edit, id: current.id };
  const id = newId();
  const blur: Blur = {
    id,
    start: 0,
    end: Math.max(0.1, duration),
    mode: "pixelate",
    strength: 1,
    keys: [{ t: 0, ...WATERMARK_BOX }],
    tracked: false,
    watermark: true,
  };
  return { edit: { ...edit, blurs: [blur, ...edit.blurs].sort((a, b) => a.start - b.start) }, id };
}

export function removeBlur(edit: Edit, id: string): Edit {
  const blurs = edit.blurs.filter((b) => b.id !== id);
  return blurs.length === edit.blurs.length ? edit : { ...edit, blurs };
}

/** Stored regions, repaired: sorted, clipped to the recording, keys sorted. Invalid ones are dropped. */
export function parseBlurs(value: unknown, duration: number): Blur[] {
  if (!Array.isArray(value)) return [];
  const out: Blur[] = [];
  for (const raw of value) {
    const r = blurSchema.safeParse(raw);
    if (!r.success) continue;
    const b = r.data;
    const end = Math.min(b.end, duration);
    if (end - b.start < 0.1 - 1e-9) continue;
    out.push({ ...b, end, keys: [...b.keys].sort((p, q) => p.t - q.t).map((k) => ({ ...k })) });
  }
  return out.sort((a, b) => a.start - b.start);
}
