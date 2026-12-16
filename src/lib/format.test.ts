import { describe, expect, it } from "vitest";
import { formatBytes, formatTimecode } from "./format";

describe("formatBytes", () => {
  it("uses decimal units", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(999)).toBe("999 B");
    expect(formatBytes(1536)).toBe("1.5 kB");
    expect(formatBytes(2_500_000_000)).toBe("2.5 GB");
  });
  it("says unknown for impossible sizes", () => {
    expect(formatBytes(-1)).toBe("unknown");
    expect(formatBytes(Number.NaN)).toBe("unknown");
  });
});

describe("formatTimecode", () => {
  it("formats minutes and seconds with tenths", () => {
    expect(formatTimecode(0)).toBe("0:00.0");
    expect(formatTimecode(83.46)).toBe("1:23.4");
  });
  it("adds hours only when needed", () => {
    expect(formatTimecode(3723)).toBe("1:02:03.0");
  });
  it("supports whole seconds", () => {
    expect(formatTimecode(65.9, 0)).toBe("1:05");
  });
});
