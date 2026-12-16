import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defaultStyle } from "@/engine/compositor/style";
import { defaultExportSettings } from "@/engine/codec/settings";
import { BUILTIN_PRESETS } from "./builtin";
import {
  parsePresetJson,
  PRESET_SCHEMA_URL,
  presetFileName,
  presetSchema,
  presetToJson,
  presetToStyle,
  styleToPreset,
} from "./schema";

describe("presets", () => {
  it("round-trips: style → preset → JSON → preset → style", () => {
    const style = { ...defaultStyle(), aspect: "9:16" as const, padding: 42 };
    const preset = styleToPreset(style, "My Shorts", {
      description: "tall",
      export: defaultExportSettings("gif"),
    });
    const text = presetToJson(preset);
    const back = parsePresetJson(text);
    expect(back).toEqual({ ok: true, preset });
    if (!back.ok) return;
    expect(presetToStyle(back.preset)).toEqual(style);
    // Stable text: the same preset always writes the same file.
    expect(presetToJson(back.preset)).toBe(text);
  });

  it.each(BUILTIN_PRESETS.map((p) => [p.name, p] as const))(
    "built-in %s survives a round trip",
    (_name, preset) => {
      const back = parsePresetJson(presetToJson(preset));
      expect(back).toEqual({ ok: true, preset });
    },
  );

  it("turns an image background into the blurred recording", () => {
    const style = { ...defaultStyle(), background: { kind: "image" as const, assetId: "a1" } };
    expect(styleToPreset(style, "Mine").style.background).toEqual({ kind: "blur", amount: 0.6 });
  });

  it("explains why a file is not a preset", () => {
    expect(parsePresetJson("nope")).toEqual({ ok: false, error: "That file is not JSON." });
    expect(parsePresetJson("{}")).toMatchObject({
      ok: false,
      error: expect.stringContaining("not a FrameCraft preset"),
    });
    const preset = BUILTIN_PRESETS[0];
    if (!preset) throw new Error("no preset");
    expect(parsePresetJson(JSON.stringify({ ...preset, version: 2 }))).toMatchObject({
      ok: false,
      error: expect.stringContaining("newer"),
    });
    const bad = { ...preset, style: { ...preset.style, padding: 9000 } };
    expect(parsePresetJson(JSON.stringify(bad))).toMatchObject({
      ok: false,
      error: expect.stringContaining("style.padding"),
    });
    const image = {
      ...preset,
      style: { ...preset.style, background: { kind: "image", assetId: "x" } },
    };
    expect(parsePresetJson(JSON.stringify(image)).ok).toBe(false);
    expect(parsePresetJson(JSON.stringify({ ...preset, extra: 1 })).ok).toBe(false);
    expect(parsePresetJson(" ".repeat(70_000)).ok).toBe(false);
  });

  it("names files after the preset", () => {
    const preset = BUILTIN_PRESETS[5];
    if (!preset) throw new Error("no preset");
    expect(presetFileName(preset)).toBe("readme-gif.framecraft.json");
  });

  it("publishes the JSON Schema the files point to", () => {
    const file = resolve(__dirname, "../../../public/schemas/preset-v1.json");
    const schema = {
      ...z.toJSONSchema(presetSchema, { target: "draft-2020-12", io: "input" }),
      $id: PRESET_SCHEMA_URL,
      title: "FrameCraft preset",
    };
    const text = `${JSON.stringify(schema, null, 2)}\n`;
    // `pnpm presets:schema` rewrites the file after a schema change.
    if (process.env.UPDATE_PRESET_SCHEMA) writeFileSync(file, text);
    expect(readFileSync(file, "utf8")).toBe(text);
  });
});
