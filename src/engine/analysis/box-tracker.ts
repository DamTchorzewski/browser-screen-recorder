/**
 * Follows a box of content from frame to frame: what Smart Blur uses to keep a secret covered while it moves
 * (a scrolling e-mail address, a window being dragged). The content inside the box at the first frame is the
 * template; every next frame is searched near where the box was, moving as fast as it did, by normalised
 * cross-correlation on grey levels. A coarse pass on every second position, then a fine pass around the best.
 * Pure TypeScript on RGBA buffers, so it is tested without a browser (box-tracker.test.ts).
 */

export interface PixelBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Largest template side in samples: a big box is sampled on a grid, which keeps every frame fast. */
const TEMPLATE_SIDE = 40;
/** Below this score the box is lost: it stays where it was last seen until the content is back. */
const LOST_SCORE = 0.45;
/** Above this score the template takes in a little of the new look (anti-aliasing, a blinking caret). */
const ADAPT_SCORE = 0.85;
const ADAPT_RATE = 0.1;

export interface TrackResult {
  box: PixelBox;
  /** Correlation of the match, -1..1; below LOST_SCORE the box was held where it was. */
  score: number;
}

/** Luma (0..255) of an RGBA frame. */
export function toGray(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    out[i] = 0.299 * (rgba[p] ?? 0) + 0.587 * (rgba[p + 1] ?? 0) + 0.114 * (rgba[p + 2] ?? 0);
  }
  return out;
}

export class BoxTracker {
  private readonly step: number;
  private readonly smoothing: number;
  private readonly cols: number;
  private readonly rows: number;
  private template: Float32Array;
  private box: PixelBox;
  private velocity = { x: 0, y: 0 };

  /** Starts from `box` in the first frame (grey levels, see toGray). */
  constructor(
    private readonly width: number,
    private readonly height: number,
    first: Float32Array,
    box: PixelBox,
  ) {
    this.box = clampPixelBox(box, width, height);
    this.step = Math.max(1, Math.ceil(Math.max(this.box.width, this.box.height) / TEMPLATE_SIDE));
    this.cols = Math.max(2, Math.floor(this.box.width / this.step));
    this.rows = Math.max(2, Math.floor(this.box.height / this.step));
    // Smoothed frames give a broad correlation peak: thin text strokes would otherwise match at one exact
    // offset only, which the coarse pass and the sampled grid both miss.
    this.smoothing = Math.max(1, Math.ceil(this.step / 2));
    const smooth = boxBlur(first, width, height, this.smoothing);
    this.template = normalise(this.sample(smooth, this.box.x, this.box.y));
  }

  /** Finds the box in the next frame. */
  next(raw: Float32Array): TrackResult {
    const frame = boxBlur(raw, this.width, this.height, this.smoothing);
    const b = this.box;
    // Search around where it would be at the same speed, as far as the box is big (it can move fast) but at
    // least 12 px and at most 96 px.
    const reach = Math.round(Math.min(96, Math.max(12, 0.6 * Math.max(b.width, b.height))));
    const cx = b.x + this.velocity.x;
    const cy = b.y + this.velocity.y;
    let best = { x: b.x, y: b.y, score: -2 };
    const coarse = 2;
    for (let dy = -reach; dy <= reach; dy += coarse) {
      for (let dx = -reach; dx <= reach; dx += coarse) {
        const s = this.score(frame, Math.round(cx + dx), Math.round(cy + dy));
        if (s > best.score) best = { x: Math.round(cx + dx), y: Math.round(cy + dy), score: s };
      }
    }
    // The place it was is always a candidate: a still box should not wander off on a flat background.
    const still = this.score(frame, b.x, b.y);
    if (still >= best.score - 1e-3) best = { x: b.x, y: b.y, score: still };
    const around = best;
    for (let dy = -coarse; dy <= coarse; dy++) {
      for (let dx = -coarse; dx <= coarse; dx++) {
        if (dx === 0 && dy === 0) continue;
        const s = this.score(frame, around.x + dx, around.y + dy);
        if (s > best.score + 1e-6) best = { x: around.x + dx, y: around.y + dy, score: s };
      }
    }
    if (best.score < LOST_SCORE) {
      this.velocity = { x: 0, y: 0 };
      return { box: { ...this.box }, score: best.score };
    }
    const moved = clampPixelBox({ ...b, x: best.x, y: best.y }, this.width, this.height);
    // A light low-pass on the speed: steady motion is predicted, a jitter is not amplified.
    this.velocity = {
      x: 0.6 * (moved.x - b.x) + 0.4 * this.velocity.x,
      y: 0.6 * (moved.y - b.y) + 0.4 * this.velocity.y,
    };
    this.box = moved;
    if (best.score > ADAPT_SCORE) {
      const now = normalise(this.sample(frame, moved.x, moved.y));
      for (let i = 0; i < now.length; i++) {
        this.template[i] = (1 - ADAPT_RATE) * (this.template[i] ?? 0) + ADAPT_RATE * (now[i] ?? 0);
      }
      this.template = normalise(this.template);
    }
    return { box: { ...moved }, score: best.score };
  }

  /** Samples the template grid with its top left at (x, y); outside the frame reads the nearest edge. */
  private sample(frame: Float32Array, x: number, y: number): Float32Array {
    const out = new Float32Array(this.cols * this.rows);
    const w = this.width;
    for (let j = 0; j < this.rows; j++) {
      const yy = Math.min(this.height - 1, Math.max(0, y + j * this.step));
      for (let i = 0; i < this.cols; i++) {
        const xx = Math.min(w - 1, Math.max(0, x + i * this.step));
        out[j * this.cols + i] = frame[yy * w + xx] ?? 0;
      }
    }
    return out;
  }

  /** Normalised cross-correlation of the template with the frame at (x, y); -2 outside the frame. */
  private score(frame: Float32Array, x: number, y: number): number {
    if (x < 0 || y < 0 || x + this.box.width > this.width || y + this.box.height > this.height) {
      return -2;
    }
    const w = this.width;
    const n = this.cols * this.rows;
    let sum = 0;
    let sum2 = 0;
    let cross = 0;
    for (let j = 0; j < this.rows; j++) {
      const row = (y + j * this.step) * w + x;
      const t = j * this.cols;
      for (let i = 0; i < this.cols; i++) {
        const v = frame[row + i * this.step] ?? 0;
        sum += v;
        sum2 += v * v;
        cross += v * (this.template[t + i] ?? 0);
      }
    }
    const variance = sum2 - (sum * sum) / n;
    // A flat patch matches nothing; the template is zero-mean, so `cross` needs no mean correction.
    if (variance < 1e-3) return 0;
    return cross / Math.sqrt(variance);
  }
}

/** A separable box blur of radius r (grey levels), edges clamped. */
export function boxBlur(src: Float32Array, width: number, height: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const n = 2 * r + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let acc = 0;
    for (let i = -r; i <= r; i++) acc += src[row + Math.min(width - 1, Math.max(0, i))] ?? 0;
    for (let x = 0; x < width; x++) {
      tmp[row + x] = acc / n;
      const add = src[row + Math.min(width - 1, x + r + 1)] ?? 0;
      const drop = src[row + Math.max(0, x - r)] ?? 0;
      acc += add - drop;
    }
  }
  for (let x = 0; x < width; x++) {
    let acc = 0;
    for (let i = -r; i <= r; i++) acc += tmp[Math.min(height - 1, Math.max(0, i)) * width + x] ?? 0;
    for (let y = 0; y < height; y++) {
      out[y * width + x] = acc / n;
      const add = tmp[Math.min(height - 1, y + r + 1) * width + x] ?? 0;
      const drop = tmp[Math.max(0, y - r) * width + x] ?? 0;
      acc += add - drop;
    }
  }
  return out;
}

/** Zero mean, unit length (a flat template stays all zeros). */
function normalise(values: Float32Array): Float32Array {
  let mean = 0;
  for (const v of values) mean += v;
  mean /= Math.max(1, values.length);
  let length = 0;
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    const d = (values[i] ?? 0) - mean;
    out[i] = d;
    length += d * d;
  }
  length = Math.sqrt(length);
  if (length > 1e-6) for (let i = 0; i < out.length; i++) out[i] = (out[i] ?? 0) / length;
  return out;
}

export function clampPixelBox(box: PixelBox, width: number, height: number): PixelBox {
  const w = Math.max(4, Math.min(width, Math.round(box.width)));
  const h = Math.max(4, Math.min(height, Math.round(box.height)));
  return {
    x: Math.max(0, Math.min(width - w, Math.round(box.x))),
    y: Math.max(0, Math.min(height - h, Math.round(box.y))),
    width: w,
    height: h,
  };
}

/** A frame for trackPath: its time and grey levels. */
export interface GrayFrame {
  t: number;
  gray: Float32Array;
}

/**
 * Tracks a box through a run of frames, forwards and backwards from the frame at `startIndex` (where the user
 * placed it), and returns one box per frame in time order.
 */
export function trackPath(
  frames: GrayFrame[],
  width: number,
  height: number,
  startIndex: number,
  box: PixelBox,
): { t: number; box: PixelBox; score: number }[] {
  const start = frames[startIndex];
  if (!start) return [];
  const out: { t: number; box: PixelBox; score: number }[] = [
    { t: start.t, box: clampPixelBox(box, width, height), score: 1 },
  ];
  const forward = new BoxTracker(width, height, start.gray, box);
  for (let i = startIndex + 1; i < frames.length; i++) {
    const f = frames[i];
    if (f) out.push({ t: f.t, ...forward.next(f.gray) });
  }
  const backward = new BoxTracker(width, height, start.gray, box);
  const before: typeof out = [];
  for (let i = startIndex - 1; i >= 0; i--) {
    const f = frames[i];
    if (f) before.push({ t: f.t, ...backward.next(f.gray) });
  }
  return [...before.reverse(), ...out];
}
