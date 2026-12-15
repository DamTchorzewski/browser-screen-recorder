/**
 * Plays audio faster or slower by resampling it with linear interpolation, like a tape: the pitch moves
 * with the speed. Simple and cheap, and the result is never longer than the video it belongs to.
 */
export function retime(planes: Float32Array[], speed: number): Float32Array[] {
  if (speed === 1) return planes;
  return planes.map((plane) => {
    const length = Math.max(0, Math.round(plane.length / speed));
    const out = new Float32Array(length);
    const last = plane.length - 1;
    for (let i = 0; i < length; i++) {
      const pos = Math.min(i * speed, last);
      const k = Math.floor(pos);
      const frac = pos - k;
      const a = plane[k] ?? 0;
      const b = plane[Math.min(k + 1, last)] ?? a;
      out[i] = a + (b - a) * frac;
    }
    return out;
  });
}
