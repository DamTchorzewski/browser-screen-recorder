import { describe, expect, it } from "vitest";
import { fitSize } from "./thumbnail";

describe("fitSize", () => {
  it("scales the longer side down to the limit", () => {
    expect(fitSize(1920, 1080, 480)).toEqual({ width: 480, height: 270 });
    expect(fitSize(1080, 1920, 480)).toEqual({ width: 270, height: 480 });
  });
  it("never scales up", () => {
    expect(fitSize(320, 200, 480)).toEqual({ width: 320, height: 200 });
  });
  it("falls back to 16:9 for an unknown size", () => {
    expect(fitSize(0, 0, 480)).toEqual({ width: 480, height: 270 });
  });
});
