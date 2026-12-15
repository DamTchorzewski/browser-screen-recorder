/**
 * Synthetic recordings with a secret that moves: the fixture set Smart Blur's box tracker is measured on.
 * A desktop of windows and text rows; on it a "secret" (an e-mail-like line of glyphs on a chip) that slides,
 * bobs, scrolls with its page or sits still, with compression-like noise on every frame. Seeded, so every run
 * draws the same frames; the true box of the secret is known for each frame.
 */

export interface MovingBoxSpec {
  name: string;
  seed: number;
  theme: "light" | "dark";
  width: number;
  height: number;
  fps: number;
  seconds: number;
  /** Size of the secret in pixels. */
  box: { width: number; height: number };
  /** Where the secret's top left is at time t (seconds), in pixels. */
  path: (t: number) => { x: number; y: number };
  /** The whole page moves with the secret (scrolling) instead of the secret over a still page. */
  scrollPage?: boolean;
  /** Grey-level noise amplitude per pixel. */
  noise: number;
}

export interface MovingBoxFrame {
  t: number;
  rgba: Uint8ClampedArray;
  box: { x: number; y: number; width: number; height: number };
}

type Rgb = [number, number, number];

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

class Layer {
  readonly data: Uint8ClampedArray;
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
  }
  rect(x: number, y: number, w: number, h: number, c: Rgb): void {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.width, Math.round(x + w));
    const y1 = Math.min(this.height, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const p = (yy * this.width + xx) * 4;
        this.data[p] = c[0];
        this.data[p + 1] = c[1];
        this.data[p + 2] = c[2];
        this.data[p + 3] = 255;
      }
    }
  }
  text(rand: () => number, x: number, y: number, w: number, h: number, ink: Rgb, gap = 14): void {
    for (let row = y + 4; row < y + h - 8; row += gap) {
      let cx = x + 6;
      const end = x + w - 10 - rand() * w * 0.3;
      while (cx < end) {
        const word = 10 + rand() * 40;
        for (let gx = cx; gx < Math.min(cx + word, end); gx += 3 + Math.floor(rand() * 3)) {
          const tall = rand() < 0.25;
          this.rect(gx, row + (tall ? 0 : 2), 1 + Math.floor(rand() * 2), tall ? 8 : 6, ink);
        }
        cx += word + 5;
      }
    }
  }
}

/** Draws the frames of one fixture. */
export function makeMovingBox(spec: MovingBoxSpec): MovingBoxFrame[] {
  const rand = mulberry32(spec.seed);
  const { width, height } = spec;
  const light = spec.theme === "light";
  const bg: Rgb = light ? [238, 239, 243] : [26, 27, 32];
  const panel: Rgb = light ? [255, 255, 255] : [44, 46, 54];
  const ink: Rgb = light ? [50, 52, 60] : [205, 207, 215];

  // The page: twice as tall as the frame when it scrolls.
  const pageHeight = spec.scrollPage ? height * 3 : height;
  const page = new Layer(width, pageHeight);
  page.rect(0, 0, width, pageHeight, bg);
  for (let i = 0; i < 6; i++) {
    const w = width * (0.25 + rand() * 0.4);
    const h = pageHeight * (0.15 + rand() * 0.3);
    const x = rand() * (width - w);
    const y = rand() * (pageHeight - h);
    page.rect(x, y, w, h, panel);
    page.text(rand, x, y, w, h, ink);
  }

  // The secret: a chip with a line of tighter glyphs, like an address in a form field.
  const secret = new Layer(spec.box.width, spec.box.height);
  secret.rect(0, 0, spec.box.width, spec.box.height, light ? [255, 236, 214] : [70, 46, 40]);
  secret.rect(0, 0, spec.box.width, 1, [200, 120, 90]);
  secret.rect(0, spec.box.height - 1, spec.box.width, 1, [200, 120, 90]);
  secret.text(
    rand,
    0,
    0,
    spec.box.width,
    spec.box.height,
    light ? [120, 40, 30] : [255, 200, 180],
    9,
  );

  const frames: MovingBoxFrame[] = [];
  const count = Math.round(spec.seconds * spec.fps);
  const noise = mulberry32(spec.seed ^ 0x9e3779b9);
  for (let f = 0; f < count; f++) {
    const t = f / spec.fps;
    const at = spec.path(t);
    const rgba = new Uint8ClampedArray(width * height * 4);
    // A scrolling page moves up by as much as the secret moves up from its start.
    const scroll = spec.scrollPage ? Math.max(0, Math.round(spec.path(0).y - at.y)) : 0;
    rgba.set(page.data.subarray(scroll * width * 4, (scroll + height) * width * 4));
    const bx = Math.round(at.x);
    const by = Math.round(at.y);
    for (let y = 0; y < spec.box.height; y++) {
      const yy = by + y;
      if (yy < 0 || yy >= height) continue;
      for (let x = 0; x < spec.box.width; x++) {
        const xx = bx + x;
        if (xx < 0 || xx >= width) continue;
        const s = (y * spec.box.width + x) * 4;
        const p = (yy * width + xx) * 4;
        rgba[p] = secret.data[s] ?? 0;
        rgba[p + 1] = secret.data[s + 1] ?? 0;
        rgba[p + 2] = secret.data[s + 2] ?? 0;
      }
    }
    for (let p = 0; p < rgba.length; p += 4) {
      const n = (noise() - 0.5) * 2 * spec.noise;
      rgba[p] = (rgba[p] ?? 0) + n;
      rgba[p + 1] = (rgba[p + 1] ?? 0) + n;
      rgba[p + 2] = (rgba[p + 2] ?? 0) + n;
      rgba[p + 3] = 255;
    }
    frames.push({ t, rgba, box: { x: bx, y: by, ...spec.box } });
  }
  return frames;
}

/** The fixture set: 10 fps like the analysis, 640 × 360 to keep the test quick. */
export const MOVING_BOXES: MovingBoxSpec[] = [
  {
    name: "slides right, light",
    seed: 11,
    theme: "light",
    width: 640,
    height: 360,
    fps: 10,
    seconds: 4,
    box: { width: 120, height: 22 },
    path: (t) => ({ x: 40 + t * 110, y: 150 }),
    noise: 4,
  },
  {
    name: "bobs and drifts, dark",
    seed: 12,
    theme: "dark",
    width: 640,
    height: 360,
    fps: 10,
    seconds: 4,
    box: { width: 100, height: 24 },
    path: (t) => ({ x: 300 + Math.sin(t * 1.6) * 180, y: 170 + Math.sin(t * 2.9) * 90 }),
    noise: 6,
  },
  {
    name: "scrolls with the page, light",
    seed: 13,
    theme: "light",
    width: 640,
    height: 360,
    fps: 10,
    seconds: 4,
    box: { width: 140, height: 20 },
    path: (t) => ({ x: 220, y: 300 - t * 60 }),
    scrollPage: true,
    noise: 4,
  },
  {
    name: "sits still, dark",
    seed: 14,
    theme: "dark",
    width: 640,
    height: 360,
    fps: 10,
    seconds: 3,
    box: { width: 90, height: 18 },
    path: () => ({ x: 480, y: 60 }),
    noise: 8,
  },
];
