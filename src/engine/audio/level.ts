import { rms } from "./ducking";

/** Quietest level the meter shows, in dBFS; anything below is an empty meter. */
export const METER_FLOOR_DB = -60;

/** A block's loudness as a meter reading: 0 at METER_FLOOR_DB and below, 1 at full scale. */
export function meterLevel(samples: Float32Array): number {
  const r = rms([samples]);
  if (r <= 0) return 0;
  const db = 20 * Math.log10(r);
  return Math.min(1, Math.max(0, (db - METER_FLOOR_DB) / -METER_FLOOR_DB));
}

/**
 * A meter that rises at once and falls slowly, like a studio meter, so short words stay readable. `fall` is the
 * share of the full scale it may drop per second.
 */
export function ballistics(previous: number, next: number, seconds: number, fall = 1.5): number {
  return next >= previous ? next : Math.max(next, previous - fall * seconds);
}
