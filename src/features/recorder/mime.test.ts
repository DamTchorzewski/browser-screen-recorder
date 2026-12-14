import { describe, expect, it } from "vitest";
import { pickMimeType, screenBitrate } from "./mime";

describe("pickMimeType", () => {
  it("prefers VP9 with Opus", () => {
    expect(pickMimeType(() => true, true)).toBe("video/webm;codecs=vp9,opus");
    expect(pickMimeType(() => true, false)).toBe("video/webm;codecs=vp9");
  });
  it("falls back to MP4 (Safari)", () => {
    expect(pickMimeType((t) => t.startsWith("video/mp4"), true)).toBe(
      "video/mp4;codecs=avc1,mp4a.40.2",
    );
  });
  it("returns null when nothing is supported", () => {
    expect(pickMimeType(() => false, true)).toBeNull();
  });
});

describe("screenBitrate", () => {
  it("scales with the pixels and stays within 2–16 Mbit/s", () => {
    expect(screenBitrate(1920, 1080)).toBe(6_220_800);
    expect(screenBitrate(640, 360)).toBe(2_000_000);
    expect(screenBitrate(3840, 2160, 60)).toBe(16_000_000);
  });
});
