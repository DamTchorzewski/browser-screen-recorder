import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast } from "./contrast";

const css = readFileSync(resolve(__dirname, "main.css"), "utf8");

/** The custom properties declared in one block (`:root {` or `.dark {`), comments removed. */
function block(selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  const body = css.slice(start, css.indexOf("\n}", start)).replace(/\/\*[\s\S]*?\*\//g, "");
  return Object.fromEntries(
    [...body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/gi)].map((m) => [m[1], (m[2] ?? "").trim()]),
  ) as Record<string, string>;
}

/** The tokens of a theme: the dark theme inherits what it does not redeclare; `var()` aliases resolved. */
function theme(selector: ":root" | ".dark"): Record<string, string> {
  const raw = selector === ":root" ? block(":root") : { ...block(":root"), ...block(".dark") };
  const get = (name: string): string => {
    const value = raw[name] ?? "";
    const alias = /^var\(--([a-z0-9-]+)\)$/.exec(value);
    return alias?.[1] ? get(alias[1]) : value;
  };
  return Object.fromEntries(Object.keys(raw).map((k) => [k, get(k)]));
}

const SURFACES = ["background", "card", "secondary"];
const TEXT_ON_SURFACES = [
  "foreground",
  "muted-foreground",
  "link",
  "destructive",
  "success",
  "warning",
];
const TEXT_PAIRS: [string, string][] = [
  ...TEXT_ON_SURFACES.flatMap((fg) => SURFACES.map((bg) => [fg, bg] as [string, string])),
  ["foreground", "hover"],
  ["primary-foreground", "primary"],
  ["accent-foreground", "accent"],
  ["record-foreground", "record"],
  ["destructive-foreground", "destructive"],
  ["secondary-foreground", "secondary"],
];
const UI_PAIRS: [string, string][] = [
  ...["input", "ring", "accent", "record", "primary", "track-audio", "track-blur"].flatMap((fg) =>
    ["background", "card"].map((bg) => [fg, bg] as [string, string]),
  ),
];
/** Ink on the coral → violet signature (the Export button): every stop. */
const EMBER = ["#FF7A59", "#FF5E7A", "#9B6BFF"];

describe.each([":root", ".dark"] as const)("theme %s", (selector) => {
  const t = theme(selector);
  it.each(TEXT_PAIRS)("%s on %s reaches 4.5:1", (fg, bg) => {
    expect(contrast(t[fg] ?? "", t[bg] ?? "")).toBeGreaterThanOrEqual(4.5);
  });
  it.each(UI_PAIRS)("%s on %s reaches 3:1", (fg, bg) => {
    expect(contrast(t[fg] ?? "", t[bg] ?? "")).toBeGreaterThanOrEqual(3);
  });
  it("ink labels on blur regions reach 4.5:1", () => {
    expect(contrast("#16131D", t["track-blur"] ?? "")).toBeGreaterThanOrEqual(4.5);
  });
});

describe("signature", () => {
  it.each(EMBER)("ink text on %s reaches 4.5:1", (stop) => {
    expect(contrast("#16131D", stop)).toBeGreaterThanOrEqual(4.5);
  });
  it("matches the hex of DESIGN.md through OKLCH", () => {
    expect(contrast("oklch(69.9% 0.1956 13.38)", "#FF5E7A")).toBeCloseTo(1, 2);
  });
});
