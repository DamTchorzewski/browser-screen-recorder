/**
 * Audio ducking: while you speak into the microphone, the sound of the screen is lowered so your voice stays on
 * top, and it comes back up a moment after you stop. It runs while recording, in the audio thread
 * (features/recorder/ducking.worklet.ts), because the two sources are mixed into one track there and can no
 * longer be told apart afterwards. Pure DSP, so it is tested without a browser.
 */

/** How far the screen sound goes down while you speak: its gain. */
export const DUCKING_LEVELS = [
  { value: 0.5, label: "Light", hint: "6 dB quieter" },
  { value: 0.25, label: "Medium", hint: "12 dB quieter" },
  { value: 0.1, label: "Strong", hint: "20 dB quieter" },
] as const;

export interface DuckingOptions {
  /** Gain of the screen sound while you speak, 0..1. */
  amount: number;
  /** Microphone RMS above which you are speaking (0.02 is about -34 dBFS). */
  threshold: number;
  /** Seconds the screen sound takes to go down. */
  attack: number;
  /** Seconds it takes to come back. */
  release: number;
  /** Seconds it stays down after the voice stops, so it does not pump between words. */
  hold: number;
}

export const DEFAULT_DUCKING: DuckingOptions = {
  amount: 0.25,
  threshold: 0.02,
  attack: 0.05,
  release: 0.4,
  hold: 0.3,
};

/** RMS of all the channels of one block. */
export function rms(channels: readonly Float32Array[]): number {
  let sum = 0;
  let n = 0;
  for (const c of channels) {
    for (let i = 0; i < c.length; i++) sum += (c[i] ?? 0) * (c[i] ?? 0);
    n += c.length;
  }
  return n ? Math.sqrt(sum / n) : 0;
}

/** Mixes the screen sound, lowered while the microphone is speaking, with the microphone. */
export class Ducker {
  private current = 1;
  private holdLeft = 0;
  private readonly attackCoef: number;
  private readonly releaseCoef: number;

  constructor(
    private readonly sampleRate: number,
    private readonly options: DuckingOptions = DEFAULT_DUCKING,
  ) {
    this.attackCoef = Math.exp(-1 / (Math.max(1e-3, options.attack) * sampleRate));
    this.releaseCoef = Math.exp(-1 / (Math.max(1e-3, options.release) * sampleRate));
  }

  /** The gain applied to the screen sound at the end of the last block. */
  get gain(): number {
    return this.current;
  }

  /**
   * One block: `out[c] = screen[c] * gain + mic[c]`. A missing channel of a source is taken from its first
   * channel (a mono microphone in a stereo mix); a missing source is silence.
   */
  process(
    screen: readonly Float32Array[],
    mic: readonly Float32Array[],
    out: readonly Float32Array[],
  ): void {
    const frames = out[0]?.length ?? 0;
    const block = frames / this.sampleRate;
    if (rms(mic) > this.options.threshold) this.holdLeft = this.options.hold;
    else this.holdLeft = Math.max(0, this.holdLeft - block);
    const target = this.holdLeft > 0 ? this.options.amount : 1;
    const coef = target < this.current ? this.attackCoef : this.releaseCoef;
    let g = this.current;
    const gains = new Float32Array(frames);
    for (let i = 0; i < frames; i++) {
      g = target + (g - target) * coef;
      gains[i] = g;
    }
    this.current = g;
    out.forEach((o, c) => {
      const s = screen[c] ?? screen[0];
      const m = mic[c] ?? mic[0];
      for (let i = 0; i < frames; i++) {
        o[i] = (s?.[i] ?? 0) * (gains[i] ?? 1) + (m?.[i] ?? 0);
      }
    });
  }
}
