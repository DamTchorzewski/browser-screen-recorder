import { ARROW_HEIGHT, rasterizeArrow } from "./cursor-shape";

/** The drawn cursor as an RGBA image (not premultiplied) with a soft shadow, and where its hotspot is. */
export interface CursorSprite {
  width: number;
  height: number;
  data: Uint8Array;
  /** The hotspot in sprite pixels. */
  hotspot: { x: number; y: number };
  /** Height of the arrow itself in sprite pixels (the sprite is larger: it has room for the shadow). */
  arrowHeight: number;
}

/** Renders the arrow at `scale` times its 100 % size, white or black, with a shadow below and to the right. */
export function cursorSprite(fill: "white" | "black", scale = 4): CursorSprite {
  const pad = Math.ceil(3 * scale);
  const r = rasterizeArrow(scale, pad);
  const { width, height } = r;
  // Shadow: the arrow's coverage, moved down a little and blurred twice with a box filter.
  let shadow = new Float32Array(width * height);
  const dx = Math.round(0.6 * scale);
  const dy = Math.round(1.2 * scale);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = x - dx;
      const sy = y - dy;
      if (sx >= 0 && sy >= 0) shadow[y * width + x] = r.alpha[sy * width + sx] ?? 0;
    }
  }
  const radius = Math.max(1, Math.round(scale));
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        let n = 0;
        for (let ky = -radius; ky <= radius; ky++) {
          for (let kx = -radius; kx <= radius; kx++) {
            const xx = x + kx;
            const yy = y + ky;
            if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
            sum += shadow[yy * width + xx] ?? 0;
            n += 1;
          }
        }
        next[y * width + x] = sum / n;
      }
    }
    shadow = next;
  }
  const body = fill === "white" ? 255 : 16;
  const edge = fill === "white" ? 16 : 255;
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const a = r.alpha[i] ?? 0;
    const f = r.fill[i] ?? 0;
    const s = (shadow[i] ?? 0) * 0.35 * (1 - a);
    const outA = a + s;
    const v = outA > 0 ? (a * (body * f + edge * (1 - f))) / outA : 0;
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = Math.round(Math.min(1, outA) * 255);
  }
  return { width, height, data, hotspot: { x: pad, y: pad }, arrowHeight: ARROW_HEIGHT * scale };
}
