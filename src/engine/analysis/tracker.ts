import { ARROW, ARROW_HEIGHT, nearestSide, rasterizeArrow } from "./cursor-shape";

/**
 * Finds the arrow cursor in the frames of a screen recording (ADR 0002). Each frame is turned to grey and
 * compared with the previous one; the cursor is searched for by normalised cross-correlation with the arrow
 * shape, but only where something moved and around where it was last seen, so a frame costs a few
 * milliseconds. When the cursor is lost, the whole frame is searched now and then. Framework-free: it runs
 * in a worker in the app and on synthetic frames in the unit tests.
 */

/**
 * Arrow sizes searched, relative to the cursor at 100 % display scaling: 60 % to 205 % in steps of 6 %. The
 * correlation drops fast with a wrong size, so the steps are small.
 */
export const SCALES: readonly number[] = Array.from({ length: 22 }, (_, i) => 0.6 * 1.06 ** i);
/** Lowest correlation accepted as the cursor. */
export const MIN_SCORE = 0.84;
/** A grey level change (0..1) that counts as motion between two frames. */
const MOTION = 0.08;
/** Side of the motion grid cells, in pixels. */
const CELL = 8;

export interface TrackerFrame {
  /** Seconds since the start of the recording. */
  t: number;
  /** The hotspot in pixels of the analysed frame, or null when the cursor was not found. */
  x: number | null;
  y: number | null;
  score: number;
  /** Index into SCALES of the matched size. */
  scale: number;
  /** Fill colour of the matched arrow: white (Windows) or black (macOS). */
  fill: "white" | "black";
  /** Share (0..1) of the pixels around the cursor that changed since the previous frame: clicks show here. */
  change: number;
}

interface Template {
  width: number;
  height: number;
  pad: number;
  /** Offsets into the frame (dy * width + dx) of the pixels used, and the zero-mean, unit-norm weights. */
  dx: Int32Array;
  dy: Int32Array;
  weight: Float32Array;
  /** For edge pixels, the side of the arrow they belong to; -1 for fill pixels. */
  side: Int8Array;
  /** Sum and centred norm of the weights of every third pixel, for the quick first look. */
  sparseSum: number;
  sparseNorm: number;
}

function makeTemplate(scale: number): Template {
  const r = rasterizeArrow(scale);
  const dx: number[] = [];
  const dy: number[] = [];
  const values: number[] = [];
  const sides: number[] = [];
  const poly = ARROW.map(([x, y]) => [x * scale, y * scale] as const);
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      const i = y * r.width + x;
      if ((r.alpha[i] ?? 0) < 0.5) continue;
      dx.push(x);
      dy.push(y);
      // White fill, black edge: the Windows arrow. The black macOS arrow is the same with the sign flipped.
      const f = r.fill[i] ?? 0;
      values.push(f);
      sides.push(f < 0.5 ? nearestSide(x - r.pad + 0.5, y - r.pad + 0.5, poly) : -1);
    }
  }
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  let norm = 0;
  for (const v of values) norm += (v - mean) ** 2;
  norm = Math.sqrt(norm) || 1;
  const weight = Float32Array.from(values, (v) => (v - mean) / norm);
  let sparseSum = 0;
  let sparseCount = 0;
  for (let k = 0; k < weight.length; k += 3) {
    sparseSum += weight[k] ?? 0;
    sparseCount += 1;
  }
  let sparseNorm = 0;
  for (let k = 0; k < weight.length; k += 3)
    sparseNorm += ((weight[k] ?? 0) - sparseSum / sparseCount) ** 2;
  return {
    sparseSum,
    sparseNorm: Math.sqrt(sparseNorm) || 1,
    width: r.width,
    height: r.height,
    pad: r.pad,
    dx: Int32Array.from(dx),
    dy: Int32Array.from(dy),
    weight,
    side: Int8Array.from(sides),
  };
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Match {
  x: number;
  y: number;
  score: number;
  scale: number;
  sign: number;
}

export class CursorTracker {
  readonly width: number;
  readonly height: number;
  /** How much smaller the analysed frame is than the recording. */
  private readonly frameScale: number;
  private readonly templates: Template[];
  private prev: Float32Array | null = null;
  private gray: Float32Array;
  private last: Match | null = null;
  /** The last place the cursor was seen, kept after `last` is given up. */
  private lastSeen: Match | null = null;
  private lostFor = 0;
  /** Sizes of the recent confident matches; after a few, the search keeps to that size and its neighbours. */
  private seenScales: number[] = [];
  /** Moving average of the accepted scores: a still cursor must keep matching about as well as it did. */
  private refScore = 0.9;
  /** The motion grid of the current frame (1 where something changed). */
  private cells = new Uint8Array(0);
  private cols = 0;

  /**
   * `sourceHeight`: the recording's own height. The arrow is searched from 60 % to 200 % of its size at 100 %
   * display scaling, which covers HiDPI captures and large-cursor settings.
   */
  constructor(width: number, height: number, sourceHeight = 1080) {
    this.width = width;
    this.height = height;
    // The arrow is drawn in screen pixels: shrinking the frame for analysis shrinks it by the same factor.
    this.frameScale = height / sourceHeight;
    this.templates = SCALES.map((s) => makeTemplate(s * this.frameScale));
    this.gray = new Float32Array(width * height);
  }

  /** Height of the arrow matched last, in pixels of the analysed frame. */
  cursorHeight(scale: number): number {
    return (SCALES[scale] ?? 1) * this.frameScale * ARROW_HEIGHT;
  }

  private lockedScales(): number[] {
    if (this.seenScales.length < 5) return SCALES.map((_, i) => i);
    const counts = new Map<number, number>();
    for (const s of this.seenScales) counts.set(s, (counts.get(s) ?? 0) + 1);
    const mode = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 7;
    return [mode - 2, mode - 1, mode, mode + 1, mode + 2].filter(
      (s) => s >= 0 && s < SCALES.length,
    );
  }

  /** Correlation of a template placed with its hotspot at (hx, hy); both polarities, the better one wins. */
  private score(t: Template, hx: number, hy: number): { score: number; sign: number } {
    const ox = hx - t.pad;
    const oy = hy - t.pad;
    if (ox < 0 || oy < 0 || ox + t.width > this.width || oy + t.height > this.height) {
      return { score: -1, sign: 1 };
    }
    const g = this.gray;
    const w = this.width;
    let dot = 0;
    let sum = 0;
    let sq = 0;
    const n = t.weight.length;
    // A quick look at every third pixel first: most places are rejected here.
    {
      let d = 0;
      let su = 0;
      let q = 0;
      let m = 0;
      for (let k = 0; k < n; k += 3) {
        const v = g[(oy + (t.dy[k] ?? 0)) * w + ox + (t.dx[k] ?? 0)] ?? 0;
        d += (t.weight[k] ?? 0) * v;
        su += v;
        q += v * v;
        m += 1;
      }
      const varSparse = q - (su * su) / m;
      // The weights of the sampled pixels are not zero-mean, so correct for their mean before comparing.
      const wSum = t.sparseSum;
      const nccSparse = (d - (wSum * su) / m) / Math.sqrt(Math.max(1e-6, varSparse)) / t.sparseNorm;
      if (Math.abs(nccSparse) < MIN_SCORE - 0.25) return { score: -1, sign: 1 };
    }
    for (let k = 0; k < n; k++) {
      const v = g[(oy + (t.dy[k] ?? 0)) * w + ox + (t.dx[k] ?? 0)] ?? 0;
      dot += (t.weight[k] ?? 0) * v;
      sum += v;
      sq += v * v;
    }
    const variance = sq - (sum * sum) / n;
    // A flat patch has no cursor in it.
    if (variance < 0.05) return { score: -1, sign: 1 };
    const ncc = dot / Math.sqrt(variance);
    return ncc >= 0 ? { score: ncc, sign: 1 } : { score: -ncc, sign: -1 };
  }

  /**
   * Checks the shape, not just the correlation: every side of the arrow must be an edge against the fill.
   * The corner of a bordered panel correlates well with the arrow's straight left side, but has no diagonals.
   */
  private verify(t: Template, hx: number, hy: number, sign: number): boolean {
    const ox = hx - t.pad;
    const oy = hy - t.pad;
    const sides = ARROW.length;
    const sum = new Float32Array(sides + 1);
    const count = new Int32Array(sides + 1);
    for (let k = 0; k < t.side.length; k++) {
      const v = this.gray[(oy + (t.dy[k] ?? 0)) * this.width + ox + (t.dx[k] ?? 0)] ?? 0;
      const slot = (t.side[k] ?? -1) + 1;
      sum[slot] = (sum[slot] ?? 0) + v;
      count[slot] = (count[slot] ?? 0) + 1;
    }
    const fill = (sum[0] ?? 0) / Math.max(1, count[0] ?? 0);
    const contrasts: number[] = [];
    for (let i = 1; i <= sides; i++) {
      if ((count[i] ?? 0) < 2) continue;
      contrasts.push(sign * (fill - (sum[i] ?? 0) / (count[i] ?? 1)));
    }
    const strongest = Math.max(...contrasts);
    if (strongest < 0.15) return false;
    return contrasts.every((c) => c >= strongest * 0.25);
  }

  /** Best verified match with its hotspot in the box, trying every position (stride 1). */
  private searchFine(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    scales: number[],
  ): Match | null {
    let best: Match | null = null;
    const left = Math.max(0, Math.floor(x0));
    const top = Math.max(0, Math.floor(y0));
    const right = Math.min(this.width - 1, Math.ceil(x1));
    const bottom = Math.min(this.height - 1, Math.ceil(y1));
    for (const s of scales) {
      const t = this.templates[s];
      if (!t) continue;
      for (let y = top; y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
          const r = this.score(t, x, y);
          if (r.score < MIN_SCORE || (best && r.score <= best.score)) continue;
          // Only a shape that passes the side check counts.
          if (!this.verify(t, x, y, r.sign)) continue;
          best = { x, y, score: r.score, scale: s, sign: r.sign };
        }
      }
    }
    return best;
  }

  /** Bounding boxes of small moving areas: where a moving cursor can be. Big changes (scrolling) are left out. */
  private motionBoxes(): { small: Box[]; large: Box[] } {
    const prev = this.prev;
    if (!prev) return { small: [], large: [] };
    const cols = Math.ceil(this.width / CELL);
    const rows = Math.ceil(this.height / CELL);
    const cells = new Uint8Array(cols * rows);
    this.cells = cells;
    this.cols = cols;
    const g = this.gray;
    for (let y = 0; y < this.height; y += 2) {
      for (let x = 0; x < this.width; x += 2) {
        const i = y * this.width + x;
        if (Math.abs((g[i] ?? 0) - (prev[i] ?? 0)) > MOTION) {
          cells[Math.floor(y / CELL) * cols + Math.floor(x / CELL)] = 1;
        }
      }
    }
    const boxes: (Box & { size: number })[] = [];
    const large: Box[] = [];
    const seen = new Uint8Array(cells.length);
    const stack: number[] = [];
    const maxCells = Math.ceil((this.cursorHeight(SCALES.length - 1) * 2.5) / CELL);
    for (let start = 0; start < cells.length; start++) {
      if (!cells[start] || seen[start]) continue;
      let cx0 = cols;
      let cy0 = rows;
      let cx1 = 0;
      let cy1 = 0;
      let size = 0;
      stack.push(start);
      seen[start] = 1;
      while (stack.length) {
        const c = stack.pop() ?? 0;
        const cx = c % cols;
        const cy = Math.floor(c / cols);
        size += 1;
        cx0 = Math.min(cx0, cx);
        cy0 = Math.min(cy0, cy);
        cx1 = Math.max(cx1, cx);
        cy1 = Math.max(cy1, cy);
        for (const [nx, ny] of [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ] as const) {
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const n = ny * cols + nx;
          if (cells[n] && !seen[n]) {
            seen[n] = 1;
            stack.push(n);
          }
        }
      }
      const box = { x0: cx0 * CELL, y0: cy0 * CELL, x1: (cx1 + 1) * CELL, y1: (cy1 + 1) * CELL };
      if (cx1 - cx0 >= maxCells || cy1 - cy0 >= maxCells) large.push(box);
      else boxes.push({ ...box, size });
    }
    return { small: boxes.sort((a, b) => b.size - a.size).slice(0, 12), large };
  }

  /** True when something changed where an arrow with its hotspot at (x, y) would be. */
  private movedAt(x: number, y: number, h: number): boolean {
    if (!this.cols) return false;
    const rows = this.cells.length / this.cols;
    const c0 = Math.max(0, Math.floor((x - 2) / CELL));
    const c1 = Math.min(this.cols - 1, Math.floor((x + h * 0.7) / CELL));
    const r0 = Math.max(0, Math.floor((y - 2) / CELL));
    const r1 = Math.min(rows - 1, Math.floor((y + h) / CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) if (this.cells[r * this.cols + c]) return true;
    }
    return false;
  }

  /** Share of pixels that changed in a ring around (x, y), outside the cursor itself. */
  private changeAround(x: number, y: number, h: number): number {
    const prev = this.prev;
    if (!prev) return 0;
    const r = Math.round(h * 2.5);
    let changed = 0;
    let total = 0;
    for (let yy = Math.max(0, y - r); yy < Math.min(this.height, y + r); yy += 2) {
      for (let xx = Math.max(0, x - r); xx < Math.min(this.width, x + r); xx += 2) {
        // Skip the cursor's own box, where it was and where it is.
        if (xx >= x - 2 && xx <= x + h * 0.7 && yy >= y - 2 && yy <= y + h + 2) continue;
        const last = this.last;
        if (
          last &&
          xx >= last.x - 2 &&
          xx <= last.x + h * 0.7 &&
          yy >= last.y - 2 &&
          yy <= last.y + h + 2
        )
          continue;
        total += 1;
        const i = yy * this.width + xx;
        if (Math.abs((this.gray[i] ?? 0) - (prev[i] ?? 0)) > MOTION) changed += 1;
      }
    }
    return total ? changed / total : 0;
  }

  /** Analyses one frame (RGBA, `width` × `height`) and returns where the cursor is. */
  push(t: number, rgba: Uint8ClampedArray | Uint8Array): TrackerFrame {
    const g = this.gray;
    for (let i = 0, p = 0; i < g.length; i++, p += 4) {
      g[i] =
        ((rgba[p] ?? 0) * 0.299 + (rgba[p + 1] ?? 0) * 0.587 + (rgba[p + 2] ?? 0) * 0.114) / 255;
    }

    const scales = this.lockedScales();
    const reach = this.cursorHeight(SCALES.length - 1);
    // Where things moved. A cursor is only picked up where something moved: text and icons that happen to
    // look like an arrow stand still.
    const { small, large } = this.motionBoxes();
    const accepted: Match[] = [];
    for (const box of small) {
      // Every pixel: the arrow's edges are a pixel wide, so a step of two can miss it altogether.
      const m = this.searchFine(box.x0 - reach, box.y0 - reach, box.x1, box.y1, scales);
      if (m && m.score >= MIN_SCORE && this.movedAt(m.x, m.y, this.cursorHeight(m.scale)))
        accepted.push(m);
    }
    // Inside a big moving area (scrolling, a playing video), only a cursor of the size seen so far that
    // matches about as well as before is believed.
    if (this.seenScales.length >= 5) {
      const around = this.last ?? this.lastSeen;
      for (const box of large) {
        // Near where the cursor was, or, once it has been lost for a while, the whole area every fifth frame.
        let area: Box = box;
        if (around && this.lostFor < 10) {
          const r = reach * 3;
          area = {
            x0: Math.max(box.x0, around.x - r),
            y0: Math.max(box.y0, around.y - r),
            x1: Math.min(box.x1, around.x + r),
            y1: Math.min(box.y1, around.y + r),
          };
          if (area.x0 > area.x1 || area.y0 > area.y1) continue;
        } else if (this.lostFor % 5 !== 0) {
          continue;
        }
        const m = this.searchFine(area.x0 - reach, area.y0 - reach, area.x1, area.y1, scales);
        if (m && m.score >= Math.max(MIN_SCORE, this.refScore - 0.06)) accepted.push(m);
      }
    }
    if (this.last) {
      // A cursor that did not move stays where it was, matching about as well as before.
      const r = 2;
      const m = this.searchFine(
        this.last.x - r,
        this.last.y - r,
        this.last.x + r,
        this.last.y + r,
        [this.last.scale],
      );
      if (m && m.score >= Math.max(MIN_SCORE, this.refScore - 0.1)) accepted.push(m);
    }
    const best = accepted.sort((a, b) => b.score - a.score)[0] ?? null;

    const found = best && best.score >= MIN_SCORE ? best : null;
    const height = this.cursorHeight(found?.scale ?? this.last?.scale ?? 7);
    const at = found ?? this.last;
    const change = at ? this.changeAround(at.x, at.y, height) : 0;

    if (found) {
      this.refScore = this.refScore * 0.8 + found.score * 0.2;
      this.lostFor = 0;
      this.last = found;
      this.lastSeen = found;
      this.seenScales = [...this.seenScales.slice(-19), found.scale];
    } else {
      this.lostFor += 1;
      if (this.lostFor > 10) this.last = null;
      // After a long absence it may come back at another size (another screen): search them all again.
      if (this.lostFor > 50) this.seenScales = [];
    }
    // Swap the buffers: this frame becomes the previous one.
    const previous = this.prev ?? new Float32Array(g.length);
    this.prev = g;
    this.gray = previous;

    return {
      t,
      x: found ? found.x : null,
      y: found ? found.y : null,
      score: best?.score ?? 0,
      scale: found?.scale ?? 7,
      fill: (found?.sign ?? 1) > 0 ? "white" : "black",
      change,
    };
  }
}
