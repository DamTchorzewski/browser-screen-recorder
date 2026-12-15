import { describe, expect, it } from "vitest";
import { sensitiveBoxes, sensitiveKind } from "./sensitive";

describe("hide text", () => {
  it("knows private text when it sees it", () => {
    expect(sensitiveKind("Contact: jane.doe+news@example.co.uk")).toBe("email");
    expect(sensitiveKind("Call +48 600 123 456")).toBe("phone");
    expect(sensitiveKind("4111 1111 1111 1111")).toBe("phone");
    expect(sensitiveKind("token ghp_abcdefghijklmnop1234")).toBe("key");
    expect(sensitiveKind("sk-live_ABCDEFGHIJKLMNOP")).toBe("key");
  });

  it("leaves ordinary text alone", () => {
    expect(sensitiveKind("Release notes for 2026")).toBeNull();
    expect(sensitiveKind("Open settings @ the top")).toBeNull();
    expect(sensitiveKind("v1.2.3")).toBeNull();
  });

  it("turns detections into padded boxes in fractions of the frame", () => {
    const boxes = sensitiveBoxes(
      [
        { rawValue: "hello world", boundingBox: { x: 10, y: 10, width: 100, height: 20 } },
        { rawValue: "me@example.com", boundingBox: { x: 100, y: 50, width: 200, height: 20 } },
      ],
      { width: 1000, height: 500 },
    );
    expect(boxes).toHaveLength(1);
    expect(boxes[0]?.kind).toBe("email");
    expect(boxes[0]?.box.x).toBeCloseTo(0.095);
    expect(boxes[0]?.box.y).toBeCloseTo(0.09);
    expect(boxes[0]?.box.width).toBeCloseTo(0.21);
    expect(boxes[0]?.box.height).toBeCloseTo(0.06);
  });
});
