import { describe, expect, it } from "vitest";
import {
  defaultExportSettings,
  estimateBytes,
  exportFileName,
  exportSettingsSchema,
  exportSize,
  frameCount,
  frameTimes,
  videoBitrate,
} from "./settings";

describe("export settings", () => {
  it("has valid defaults for every format", () => {
    for (const f of ["mp4", "webm", "gif"] as const) {
      expect(exportSettingsSchema.safeParse(defaultExportSettings(f)).success).toBe(true);
    }
    expect(defaultExportSettings("gif")).toMatchObject({ resolution: 480, fps: 15 });
  });

  it("sizes the frame from the aspect and the short side", () => {
    const fhd = { width: 1920, height: 1080 };
    expect(exportSize("16:9", fhd, 720)).toEqual({ width: 1280, height: 720 });
    expect(exportSize("9:16", fhd, 1080)).toEqual({ width: 1080, height: 1920 });
    expect(exportSize("16:9", fhd, 2160)).toEqual({ width: 3840, height: 2160 });
  });

  it("counts frames and spaces them by 1/fps", () => {
    expect(frameCount(5, 30)).toBe(150);
    expect(frameCount(2.01, 30)).toBe(60);
    expect(frameCount(0, 30)).toBe(1);
    expect(frameTimes(0.1, 30)).toEqual([0, 1 / 30, 2 / 30]);
  });

  it("gives 1080p30 about 6 Mbit/s and doubles it for high quality", () => {
    const size = { width: 1920, height: 1080 };
    expect(videoBitrate(size, 30, "standard")).toBe(6_220_800);
    expect(videoBitrate(size, 30, "high")).toBe(12_441_600);
    expect(videoBitrate({ width: 320, height: 180 }, 10, "standard")).toBe(1_000_000);
    expect(videoBitrate({ width: 3840, height: 2160 }, 60, "high")).toBe(80_000_000);
  });

  it("estimates the file size from the bitrate and the duration", () => {
    const size = { width: 1920, height: 1080 };
    const s = defaultExportSettings("mp4");
    expect(estimateBytes(s, size, 10, false)).toBe(Math.round((6_220_800 * 10) / 8));
    expect(estimateBytes(s, size, 10, true)).toBe(Math.round(((6_220_800 + 128_000) * 10) / 8));
  });

  it("makes a safe file name", () => {
    expect(exportFileName("Demo: v2/final?", "mp4")).toBe("Demo- v2-final-.mp4");
    expect(exportFileName("   ", "gif")).toBe("FrameCraft.gif");
  });
});
