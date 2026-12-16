import { describe, expect, it } from "vitest";
import { peaksFromBlocks, thumbnailTimes } from "./overview";

describe("overview", () => {
  it("puts each thumbnail in the middle of its slice", () => {
    expect(thumbnailTimes(10, 4)).toEqual([1.25, 3.75, 6.25, 8.75]);
  });

  it("keeps the loudest sample of each slice over every channel", () => {
    const peaks = peaksFromBlocks(
      [
        {
          timestamp: 0,
          sampleRate: 4,
          channels: [new Float32Array([0.1, -0.5, 0.2, 0]), new Float32Array([0, 0, -0.9, 0])],
        },
        { timestamp: 1, sampleRate: 4, channels: [new Float32Array([0.3, 0, 0, 0])] },
      ],
      2,
      4,
    );
    expect([...peaks].map((v) => Math.round(v * 10) / 10)).toEqual([0.5, 0.9, 0.3, 0]);
  });
});
