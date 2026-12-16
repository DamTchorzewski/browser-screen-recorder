import { rasterizeArrow, type ArrowRaster } from "../cursor-shape";

/**
 * Synthetic screen recordings with a known cursor path: the fixture set the tracker's accuracy is measured on
 * (ADR 0002). A scene looks like a desktop (windows, title bars, rows of text, buttons) and has the things
 * that make tracking hard: scrolling text, a spinner, a playing video, compression-like noise, a cursor that
 * leaves the screen, clicks that light up a button. Seeded, so every run draws the same frames.
 */

export interface FixtureSpec {
  name: string;
  seed: number;
  theme: "light" | "dark";
  /** Arrow fill: white with a black edge (Windows) or black with a white edge and a shadow (macOS). */
  cursor: "white" | "black";
  /** Display scaling of the cursor: 1 at 100 %, 2 on a Retina screen. */
  dpi: number;
  seconds: number;
  fps: number;
  /** Size of the analysed frame; the recording is 1080p. */
  width: number;
  height: number;
}

export interface FixtureFrame {
  t: number;
  rgba: Uint8ClampedArray;
  /** The true hotspot in analysed pixels, or null while the cursor is off screen. */
  cursor: { x: number; y: number } | null;
}

export interface Fixture {
  spec: FixtureSpec;
  frames: FixtureFrame[];
  clicks: { t: number; x: number; y: number }[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rgb = [number, number, number];

class Canvas {
  constructor(
    readonly width: number,
    readonly height: number,
    readonly data = new Uint8ClampedArray(width * height * 4),
  ) {}

  rect(x: number, y: number, w: number, h: number, c: Rgb, alpha = 1): void {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.width, Math.round(x + w));
    const y1 = Math.min(this.height, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const p = (yy * this.width + xx) * 4;
        this.data[p] = (this.data[p] ?? 0) * (1 - alpha) + c[0] * alpha;
        this.data[p + 1] = (this.data[p + 1] ?? 0) * (1 - alpha) + c[1] * alpha;
        this.data[p + 2] = (this.data[p + 2] ?? 0) * (1 - alpha) + c[2] * alpha;
        this.data[p + 3] = 255;
      }
    }
  }

  copyFrom(other: Canvas): void {
    this.data.set(other.data);
  }
}

/** Rows of glyph-like strokes: what text looks like to a tracker. */
function text(
  c: Canvas,
  rand: () => number,
  x: number,
  y: number,
  w: number,
  h: number,
  ink: Rgb,
  offset = 0,
): void {
  for (let row = y + 4 - (offset % 14); row < y + h - 8; row += 14) {
    if (row < y) continue;
    let cx = x + 6;
    const end = x + w - 10 - rand() * w * 0.3;
    while (cx < end) {
      const word = 10 + rand() * 40;
      for (let gx = cx; gx < Math.min(cx + word, end); gx += 3 + Math.floor(rand() * 3)) {
        const tall = rand() < 0.25;
        c.rect(gx, row + (tall ? 0 : 2), 1 + Math.floor(rand() * 2), tall ? 8 : 6, ink);
      }
      cx += word + 5;
    }
  }
}

const MAC_ARROW: readonly (readonly [number, number])[] = [
  [0, 0],
  [0, 16],
  [3.8, 12.4],
  [6.4, 18.4],
  [8.9, 17.4],
  [6.4, 11.6],
  [11.3, 11.6],
];

function drawCursor(
  c: Canvas,
  r: ArrowRaster,
  hx: number,
  hy: number,
  fill: Rgb,
  edge: Rgb,
  shadow: boolean,
): void {
  if (shadow) {
    for (let y = 0; y < r.height; y++) {
      for (let x = 0; x < r.width; x++) {
        const a = (r.alpha[y * r.width + x] ?? 0) * 0.3;
        if (a > 0) c.rect(hx - r.pad + x + 1, hy - r.pad + y + 2, 1, 1, [0, 0, 0], a);
      }
    }
  }
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      const i = y * r.width + x;
      const a = r.alpha[i] ?? 0;
      if (a <= 0) continue;
      const f = r.fill[i] ?? 0;
      const col: Rgb = [
        fill[0] * f + edge[0] * (1 - f),
        fill[1] * f + edge[1] * (1 - f),
        fill[2] * f + edge[2] * (1 - f),
      ];
      c.rect(hx - r.pad + x, hy - r.pad + y, 1, 1, col, a);
    }
  }
}

/** The macOS-shaped arrow: slightly different proportions from the template the tracker searches with. */
function macRaster(scale: number): ArrowRaster {
  return rasterizeArrow(scale, 1, MAC_ARROW);
}

export function makeFixture(spec: FixtureSpec): Fixture {
  const rand = mulberry32(spec.seed);
  const { width, height } = spec;
  const light = spec.theme === "light";
  const bg: Rgb = light ? [236, 238, 242] : [28, 29, 34];
  const panel: Rgb = light ? [255, 255, 255] : [44, 46, 54];
  const bar: Rgb = light ? [222, 224, 230] : [58, 60, 70];
  const ink: Rgb = light ? [40, 42, 48] : [210, 212, 220];
  const accent: Rgb = [60, 120, 230];

  // The static desktop.
  const base = new Canvas(width, height);
  base.rect(0, 0, width, height, bg);
  const windows: { x: number; y: number; w: number; h: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const w = width * (0.3 + rand() * 0.35);
    const h = height * (0.3 + rand() * 0.4);
    const x = rand() * (width - w);
    const y = rand() * (height - h);
    windows.push({ x, y, w, h });
    base.rect(x - 1, y - 1, w + 2, h + 2, light ? [200, 202, 210] : [70, 72, 82]);
    base.rect(x, y, w, h, panel);
    base.rect(x, y, w, 22, bar);
    for (let b = 0; b < 3; b++)
      base.rect(
        x + 8 + b * 14,
        y + 7,
        8,
        8,
        [
          [230, 90, 80],
          [230, 180, 60],
          [90, 190, 90],
        ][b] as Rgb,
      );
    text(base, rand, x, y + 28, w, h - 28, ink);
  }
  // Buttons the cursor will click.
  const buttons: { x: number; y: number; w: number; h: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const b = { x: 40 + rand() * (width - 160), y: 40 + rand() * (height - 100), w: 70, h: 24 };
    buttons.push(b);
    base.rect(b.x, b.y, b.w, b.h, bar);
    text(base, rand, b.x + 6, b.y + 2, b.w - 12, 20, ink);
  }

  const scroll = windows[0] ?? { x: 0, y: 0, w: width / 3, h: height / 3 };
  const video = { x: width * 0.62, y: height * 0.08, w: width * 0.3, h: height * 0.24 };
  const spinner = { x: width * 0.08, y: height * 0.85 };

  // The cursor path: moves between targets (often a button), pauses, sometimes clicks, sometimes leaves.
  const n = Math.round(spec.seconds * spec.fps);
  const path: ({ x: number; y: number } | null)[] = [];
  const clickFrames = new Map<number, number>();
  let pos = { x: width / 2, y: height / 2 };
  while (path.length < n) {
    const r = rand();
    if (r < 0.06) {
      // Off screen for a moment.
      const frames = Math.round((0.5 + rand()) * spec.fps);
      for (let i = 0; i < frames; i++) path.push(null);
      continue;
    }
    const button = rand() < 0.5 ? buttons[Math.floor(rand() * buttons.length)] : null;
    const target = button
      ? { x: button.x + 10 + rand() * (button.w - 20), y: button.y + 6 + rand() * (button.h - 12) }
      : { x: 20 + rand() * (width - 60), y: 20 + rand() * (height - 60) };
    const move = Math.max(2, Math.round((0.3 + rand() * 1.0) * spec.fps));
    for (let i = 1; i <= move; i++) {
      const k = i / move;
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      path.push({ x: pos.x + (target.x - pos.x) * e, y: pos.y + (target.y - pos.y) * e });
    }
    pos = target;
    const pause = Math.round((0.3 + rand() * 1.2) * spec.fps);
    for (let i = 0; i < pause; i++) {
      if (i === Math.floor(pause / 2) && button)
        clickFrames.set(path.length, buttons.indexOf(button));
      path.push({ ...pos });
    }
  }
  path.length = n;

  const scale = spec.dpi * (height / 1080);
  const raster = spec.cursor === "black" ? macRaster(scale) : rasterizeArrow(scale);
  const fill: Rgb = spec.cursor === "white" ? [255, 255, 255] : [12, 12, 12];
  const edge: Rgb = spec.cursor === "white" ? [0, 0, 0] : [250, 250, 250];

  const frames: FixtureFrame[] = [];
  const clicks: Fixture["clicks"] = [];
  const frame = new Canvas(width, height);
  const lit = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const t = i / spec.fps;
    frame.copyFrom(base);
    // Scrolling text in one window during the middle third.
    if (i > n / 3 && i < (2 * n) / 3) {
      frame.rect(scroll.x, scroll.y + 24, scroll.w, scroll.h - 24, panel);
      text(
        frame,
        mulberry32(spec.seed + 7),
        scroll.x,
        scroll.y + 24,
        scroll.w,
        scroll.h - 24,
        ink,
        (i - n / 3) * 3,
      );
    }
    // A playing video: blocks of colour that change every frame.
    const vr = mulberry32(spec.seed * 31 + i);
    for (let by = 0; by < 6; by++) {
      for (let bx = 0; bx < 8; bx++) {
        const v = 60 + vr() * 150;
        frame.rect(
          video.x + (bx * video.w) / 8,
          video.y + (by * video.h) / 6,
          video.w / 8 + 1,
          video.h / 6 + 1,
          [v, v * 0.8, v * 0.6],
        );
      }
    }
    // A spinner.
    const a = (i / spec.fps) * Math.PI * 2;
    frame.rect(spinner.x + Math.cos(a) * 10, spinner.y + Math.sin(a) * 10, 6, 6, accent);
    // A clicked button lights up for a few frames.
    const clicked = clickFrames.get(i);
    if (clicked !== undefined) {
      lit.set(clicked, 3);
      const p = path[i];
      if (p) clicks.push({ t, x: Math.round(p.x), y: Math.round(p.y) });
    }
    for (const [index, left] of lit) {
      const b = buttons[index];
      if (b) frame.rect(b.x, b.y, b.w, b.h, accent);
      if (left <= 1) lit.delete(index);
      else lit.set(index, left - 1);
    }
    const p = path[i] ?? null;
    const hot = p ? { x: Math.round(p.x), y: Math.round(p.y) } : null;
    if (hot) drawCursor(frame, raster, hot.x, hot.y, fill, edge, spec.cursor === "black");
    // Compression-like noise.
    const noise = mulberry32(spec.seed * 977 + i);
    const out = new Uint8ClampedArray(frame.data);
    for (let k = 0; k < out.length; k += 4) {
      const d = (noise() - 0.5) * 8;
      out[k] = (out[k] ?? 0) + d;
      out[k + 1] = (out[k + 1] ?? 0) + d;
      out[k + 2] = (out[k + 2] ?? 0) + d;
    }
    frames.push({ t, rgba: out, cursor: hot });
  }
  return { spec, frames, clicks };
}

/** The fixture set: both arrow colours, both themes, 100 % to 200 % scaling. */
export const FIXTURES: FixtureSpec[] = [
  {
    name: "windows light 100%",
    seed: 1,
    theme: "light",
    cursor: "white",
    dpi: 1,
    seconds: 12,
    fps: 10,
    width: 1280,
    height: 720,
  },
  {
    name: "windows dark 125%",
    seed: 2,
    theme: "dark",
    cursor: "white",
    dpi: 1.25,
    seconds: 12,
    fps: 10,
    width: 1280,
    height: 720,
  },
  {
    name: "macos light 200%",
    seed: 3,
    theme: "light",
    cursor: "black",
    dpi: 2,
    seconds: 12,
    fps: 10,
    width: 1280,
    height: 720,
  },
  {
    name: "macos dark 150%",
    seed: 4,
    theme: "dark",
    cursor: "black",
    dpi: 1.5,
    seconds: 12,
    fps: 10,
    width: 1280,
    height: 720,
  },
  {
    name: "windows light 150%",
    seed: 5,
    theme: "light",
    cursor: "white",
    dpi: 1.5,
    seconds: 12,
    fps: 10,
    width: 1280,
    height: 720,
  },
  {
    name: "macos light 100%",
    seed: 6,
    theme: "light",
    cursor: "black",
    dpi: 1,
    seconds: 12,
    fps: 10,
    width: 1280,
    height: 720,
  },
];
