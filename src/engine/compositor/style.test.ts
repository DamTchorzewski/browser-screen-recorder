import { describe, expect, it } from "vitest";
import { defaultStyle, GRADIENTS, parseStyle, styleSchema } from "./style";

describe("style", () => {
  it("has a valid default", () => {
    expect(styleSchema.safeParse(defaultStyle()).success).toBe(true);
  });

  it("ships valid built-in gradients with unique names", () => {
    for (const g of GRADIENTS) {
      expect(
        styleSchema.shape.background.safeParse({ kind: "gradient", ...g, name: undefined }).success,
      ).toBe(true);
    }
    expect(new Set(GRADIENTS.map((g) => g.name)).size).toBe(GRADIENTS.length);
  });

  it("keeps a valid stored style as it is", () => {
    const s = { ...defaultStyle(), padding: 10, aspect: "9:16" as const };
    expect(parseStyle(s)).toEqual(s);
  });

  it("repairs a broken style field by field", () => {
    const repaired = parseStyle({ padding: 40, radius: -5, aspect: "21:9", camera: "yes" });
    const base = defaultStyle();
    expect(repaired.padding).toBe(40);
    expect(repaired.radius).toBe(base.radius);
    expect(repaired.aspect).toBe(base.aspect);
    expect(repaired.camera).toEqual(base.camera);
  });

  it("falls back to the default for nothing at all", () => {
    expect(parseStyle(undefined)).toEqual(defaultStyle());
    expect(parseStyle("x")).toEqual(defaultStyle());
  });
});
