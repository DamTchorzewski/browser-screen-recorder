import { describe, expect, it } from "vitest";
import { FIXTURES, makeFixture } from "./testing/synthetic";
import { detectClicks } from "./track";
import { CursorTracker, type TrackerFrame } from "./tracker";

/** A detection within this many analysed pixels (about 6 px at 1080p) of the true hotspot is correct. */
const TOLERANCE = 4;

describe("cursor tracker on the fixture set", () => {
  const results = FIXTURES.map((spec) => {
    const fixture = makeFixture(spec);
    const tracker = new CursorTracker(spec.width, spec.height, 1080);
    let visible = 0;
    let correct = 0;
    let ghosts = 0;
    let hidden = 0;
    let ms = 0;
    const out: TrackerFrame[] = [];
    for (const frame of fixture.frames) {
      const started = performance.now();
      const r = tracker.push(frame.t, frame.rgba);
      ms += performance.now() - started;
      out.push(r);
      if (frame.cursor) {
        visible += 1;
        if (
          r.x !== null &&
          r.y !== null &&
          Math.hypot(r.x - frame.cursor.x, r.y - frame.cursor.y) <= TOLERANCE
        )
          correct += 1;
      } else {
        hidden += 1;
        if (r.x !== null) ghosts += 1;
      }
    }
    // Clicks: a detected click within a quarter second and 1 % of the frame of a true one.
    const found = detectClicks(out, spec.width, spec.height);
    const matches = (a: [number, number, number], b: { t: number; x: number; y: number }) =>
      Math.abs(a[0] - b.t) <= 0.25 &&
      Math.hypot(a[1] - b.x / spec.width, a[2] - b.y / spec.height) <= 0.01;
    const hit = fixture.clicks.filter((c) => found.some((f) => matches(f, c))).length;
    const right = found.filter((f) => fixture.clicks.some((c) => matches(f, c))).length;
    return {
      name: spec.name,
      clickRecall: fixture.clicks.length ? hit / fixture.clicks.length : 1,
      clickPrecision: found.length ? right / found.length : 1,
      accuracy: correct / visible,
      ghosts: hidden ? ghosts / hidden : 0,
      msPerFrame: Math.round(ms / fixture.frames.length),
    };
  });

  it("finds the cursor in at least 90 % of the frames overall", () => {
    console.table(results);
    const mean = results.reduce((a, r) => a + r.accuracy, 0) / results.length;
    expect(mean).toBeGreaterThanOrEqual(0.9);
  });

  it("does well on every theme and scale", () => {
    for (const r of results) expect(r.accuracy, r.name).toBeGreaterThanOrEqual(0.8);
  });

  it("finds most clicks and few that did not happen", () => {
    const recall = results.reduce((a, r) => a + r.clickRecall, 0) / results.length;
    const precision = results.reduce((a, r) => a + r.clickPrecision, 0) / results.length;
    expect(recall).toBeGreaterThanOrEqual(0.8);
    expect(precision).toBeGreaterThanOrEqual(0.8);
  });

  it("rarely reports a cursor that is not there", () => {
    for (const r of results) expect(r.ghosts, r.name).toBeLessThanOrEqual(0.2);
  });
});
