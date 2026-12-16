import { describe, expect, it } from "vitest";
import { gifDelays, GifWriter } from "./gif";

describe("gif", () => {
  it("keeps the total duration exact at frame rates GIF cannot express", () => {
    const delays = gifDelays(15, 15);
    expect(delays.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(new Set(delays)).toEqual(new Set([60, 70]));
    expect(gifDelays(20, 20)).toEqual(Array(20).fill(50));
  });

  it("writes a valid looping GIF", async () => {
    const writer = new GifWriter(2, 2, gifDelays(2, 10));
    const red = new Uint8ClampedArray([
      255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255,
    ]);
    writer.addFrame(red);
    writer.addFrame(red.map((v, i) => (i % 4 === 2 ? 255 : i % 4 === 0 ? 0 : v)));
    const bytes = new Uint8Array(await writer.finish().arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 6))).toBe("GIF89a");
    expect(bytes.at(-1)).toBe(0x3b);
    expect(new TextDecoder().decode(bytes)).toContain("NETSCAPE2.0");
  });
});
