import { describe, expect, it } from "vitest";
import { DEFAULT_DUCKING, Ducker, rms } from "./ducking";
import { ballistics, meterLevel } from "./level";

const RATE = 48_000;
const BLOCK = 128;
const tone = (amp: number) => Float32Array.from({ length: BLOCK }, (_, i) => amp * Math.sin(i / 3));
const silence = () => new Float32Array(BLOCK);

/** Runs the ducker for `seconds` with a constant screen sound and the given microphone; returns the last gain. */
function run(d: Ducker, seconds: number, mic: () => Float32Array): number {
  const blocks = Math.round((seconds * RATE) / BLOCK);
  for (let b = 0; b < blocks; b++) {
    const out = [new Float32Array(BLOCK), new Float32Array(BLOCK)];
    d.process([tone(0.5), tone(0.5)], [mic()], out);
  }
  return d.gain;
}

describe("ducking", () => {
  it("leaves the screen sound alone while nobody speaks", () => {
    const d = new Ducker(RATE);
    expect(run(d, 1, silence)).toBeCloseTo(1, 5);
  });

  it("lowers the screen sound quickly while you speak", () => {
    const d = new Ducker(RATE);
    expect(run(d, 0.3, () => tone(0.2))).toBeCloseTo(DEFAULT_DUCKING.amount, 2);
  });

  it("holds, then brings it back after you stop", () => {
    const d = new Ducker(RATE);
    run(d, 0.5, () => tone(0.2));
    expect(run(d, 0.2, silence)).toBeCloseTo(DEFAULT_DUCKING.amount, 2);
    expect(run(d, 2.5, silence)).toBeGreaterThan(0.98);
  });

  it("mixes the microphone at full level and spreads a mono microphone over both channels", () => {
    const d = new Ducker(RATE, { ...DEFAULT_DUCKING, attack: 1e-4 });
    const out = [new Float32Array(BLOCK), new Float32Array(BLOCK)];
    const mic = tone(0.2);
    d.process([silence(), silence()], [mic], out);
    expect(out[0]).toEqual(mic);
    expect(out[1]).toEqual(mic);
  });

  it("measures RMS over every channel", () => {
    expect(rms([Float32Array.from([1, -1]), Float32Array.from([0, 0])])).toBeCloseTo(Math.SQRT1_2);
    expect(rms([])).toBe(0);
  });
});

describe("level meter", () => {
  it("maps dBFS to 0..1 between the floor and full scale", () => {
    expect(meterLevel(new Float32Array(64))).toBe(0);
    expect(meterLevel(new Float32Array(64).fill(1))).toBe(1);
    expect(meterLevel(new Float32Array(64).fill(0.001))).toBeCloseTo(0, 5);
    expect(meterLevel(new Float32Array(64).fill(0.1))).toBeCloseTo(2 / 3, 5);
  });

  it("rises at once and falls slowly", () => {
    expect(ballistics(0.2, 0.9, 0.016)).toBe(0.9);
    expect(ballistics(0.9, 0, 0.1)).toBeCloseTo(0.75);
    expect(ballistics(0.9, 0.8, 1)).toBe(0.8);
  });
});
