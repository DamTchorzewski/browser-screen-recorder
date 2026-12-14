import { describe, expect, it } from "vitest";
import { isDark, parseTheme } from "./theme";

describe("isDark", () => {
  it("follows the system only for the system preference", () => {
    expect(isDark("system", true)).toBe(true);
    expect(isDark("system", false)).toBe(false);
    expect(isDark("light", true)).toBe(false);
    expect(isDark("dark", false)).toBe(true);
  });
});

describe("parseTheme", () => {
  it("accepts the three preferences and falls back to system", () => {
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("sepia")).toBe("system");
    expect(parseTheme(null)).toBe("system");
  });
});
