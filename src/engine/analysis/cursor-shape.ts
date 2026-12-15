/**
 * The arrow cursor, as a polygon with its hotspot at (0, 0), in pixels of a cursor at 100 % scale on a
 * 1080p screen. Windows and macOS draw nearly the same arrow; they differ in colour (white with a black edge,
 * or black with a white edge), which the tracker handles by matching either polarity.
 */
export const ARROW: readonly (readonly [number, number])[] = [
  [0, 0],
  [0, 17],
  [4, 13],
  [7, 20],
  [10, 19],
  [7, 12],
  [12, 12],
];
/** Height of the arrow at 100 %, in pixels. */
export const ARROW_HEIGHT = 20;
/** Width of the arrow's edge at 100 %, in pixels. */
export const ARROW_EDGE = 1.2;

function insidePolygon(
  x: number,
  y: number,
  poly: readonly (readonly [number, number])[],
): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] ?? [0, 0];
    const [xj, yj] = poly[j] ?? [0, 0];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Index of the polygon side closest to (x, y): side i runs from point i - 1 to point i. */
export function nearestSide(
  x: number,
  y: number,
  poly: readonly (readonly [number, number])[],
): number {
  let best = Infinity;
  let side = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j] ?? [0, 0];
    const [bx, by] = poly[i] ?? [0, 0];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
    if (d < best) {
      best = d;
      side = i;
    }
  }
  return side;
}

function distanceToEdge(
  x: number,
  y: number,
  poly: readonly (readonly [number, number])[],
): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j] ?? [0, 0];
    const [bx, by] = poly[i] ?? [0, 0];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}

/**
 * The arrow drawn at a scale: per pixel, how much of it is covered (alpha) and how much of that is fill
 * rather than edge. The grid starts `pad` pixels above and left of the hotspot. Antialiased with 4 × 4
 * subsamples, like the real cursor after scaling and video compression.
 */
export interface ArrowRaster {
  width: number;
  height: number;
  pad: number;
  alpha: Float32Array;
  fill: Float32Array;
}

export function rasterizeArrow(
  scale: number,
  pad = 1,
  shape: readonly (readonly [number, number])[] = ARROW,
): ArrowRaster {
  const poly = shape.map(([x, y]) => [x * scale, y * scale] as const);
  const edge = Math.max(0.8, ARROW_EDGE * scale);
  const width = Math.ceil(12 * scale) + pad * 2 + 1;
  const height = Math.ceil(ARROW_HEIGHT * scale) + pad * 2 + 1;
  const alpha = new Float32Array(width * height);
  const fill = new Float32Array(width * height);
  const n = 4;
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      let covered = 0;
      let filled = 0;
      for (let sy = 0; sy < n; sy++) {
        for (let sx = 0; sx < n; sx++) {
          const x = px - pad + (sx + 0.5) / n;
          const y = py - pad + (sy + 0.5) / n;
          if (!insidePolygon(x, y, poly)) continue;
          covered += 1;
          if (distanceToEdge(x, y, poly) >= edge) filled += 1;
        }
      }
      const i = py * width + px;
      alpha[i] = covered / (n * n);
      fill[i] = covered ? filled / covered : 0;
    }
  }
  return { width, height, pad, alpha, fill };
}
