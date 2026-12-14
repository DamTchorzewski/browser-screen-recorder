import { describe, expect, it } from "vitest";
import { describeCaptureError } from "./capture";

const err = (name: string) => Object.assign(new Error(name), { name });

describe("describeCaptureError", () => {
  it("explains a cancelled screen picker", () => {
    expect(describeCaptureError(err("NotAllowedError"), "screen")).toMatch(/Sharing was cancelled/);
  });
  it("tells how to allow a blocked device", () => {
    expect(describeCaptureError(err("NotAllowedError"), "camera")).toMatch(
      /Allow it in the address bar/,
    );
  });
  it("names a busy or missing device", () => {
    expect(describeCaptureError(err("NotReadableError"), "microphone")).toMatch(/busy/);
    expect(describeCaptureError(err("NotFoundError"), "camera")).toBe(
      "No camera was found. Connect one, or switch it off.",
    );
  });
  it("has a fallback", () => {
    expect(describeCaptureError("weird", "screen")).toBe("The screen could not be started.");
  });
});
