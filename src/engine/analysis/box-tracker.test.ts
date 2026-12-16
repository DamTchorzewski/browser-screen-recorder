import { describe, expect, it } from "vitest";
import { BoxTracker, clampPixelBox, toGray, trackPath, type GrayFrame } from "./box-tracker";
import { makeMovingBox, MOVING_BOXES } from "./testing/moving-box";

describe("box tracker on the moving-box fixtures", () => {
  for (const spec of MOVING_BOXES) {
    it(`follows the secret: ${spec.name}`, () => {
      const frames = makeMovingBox(spec);
      const gray: GrayFrame[] = frames.map((f) => ({
        t: f.t,
        gray: toGray(f.rgba, spec.width, spec.height),
      }));
      // Placed by the user in the middle of the run: tracked forwards and backwards from there.
      const start = Math.floor(frames.length / 2);
      const placed = frames[start]?.box;
      if (!placed) throw new Error("no frame");
      const begun = performance.now();
      const path = trackPath(gray, spec.width, spec.height, start, placed);
      const ms = (performance.now() - begun) / frames.length;
      expect(path).toHaveLength(frames.length);
      const errors = path.map((p, i) => {
        const truth = frames[i]?.box ?? placed;
        return Math.hypot(p.box.x - truth.x, p.box.y - truth.y);
      });
      const mean = errors.reduce((a, b) => a + b, 0) / errors.length;
      const worst = Math.max(...errors);
      console.info(
        `${spec.name}: mean ${mean.toFixed(2)} px, worst ${worst.toFixed(1)} px, ${ms.toFixed(1)} ms/frame`,
      );
      expect(mean).toBeLessThan(1.5);
      expect(worst).toBeLessThanOrEqual(4);
      // Every true box stays covered: the tracked box overlaps it by at least 80 %.
      for (const [i, p] of path.entries()) {
        const truth = frames[i]?.box ?? placed;
        const ix = Math.max(
          0,
          Math.min(p.box.x + p.box.width, truth.x + truth.width) - Math.max(p.box.x, truth.x),
        );
        const iy = Math.max(
          0,
          Math.min(p.box.y + p.box.height, truth.y + truth.height) - Math.max(p.box.y, truth.y),
        );
        expect((ix * iy) / (truth.width * truth.height)).toBeGreaterThan(0.8);
      }
    });
  }

  it("holds the box where it was when the content is gone", () => {
    const spec = MOVING_BOXES[0];
    if (!spec) throw new Error("no fixture");
    const frames = makeMovingBox(spec);
    const first = frames[0];
    if (!first) throw new Error("no frame");
    const tracker = new BoxTracker(
      spec.width,
      spec.height,
      toGray(first.rgba, spec.width, spec.height),
      first.box,
    );
    const blank = new Float32Array(spec.width * spec.height).fill(128);
    const result = tracker.next(blank);
    expect(result.score).toBeLessThan(0.45);
    expect(result.box).toEqual(clampPixelBox(first.box, spec.width, spec.height));
  });

  it("keeps a box inside the frame", () => {
    expect(clampPixelBox({ x: -10, y: 350, width: 50, height: 40 }, 640, 360)).toEqual({
      x: 0,
      y: 320,
      width: 50,
      height: 40,
    });
  });
});
