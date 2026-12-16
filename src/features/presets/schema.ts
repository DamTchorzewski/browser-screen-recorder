import { z } from "zod";
import { exportSettingsSchema, type ExportSettings } from "@/engine/codec/settings";
import { backgroundSchema, styleSchema, type ProjectStyle } from "@/engine/compositor/style";

/**
 * A preset: a saved look (and, optionally, export settings) as a small JSON file that can be shared. The
 * format is versioned and validated by this schema; its JSON Schema is published at
 * `/schemas/preset-v1.json` (written from this file by `pnpm presets:schema`, checked by a test).
 */

export const PRESET_FORMAT = "framecraft-preset";
export const PRESET_SCHEMA_URL = "https://framecraft.damreboot.pl/schemas/preset-v1.json";
/** Largest preset file accepted on import; a real one is about 1 KB. */
export const MAX_PRESET_BYTES = 64 * 1024;

const [gradient, solid, , blur] = backgroundSchema.options;
/** An image background lives in this browser only, so a preset carries a gradient, a colour or the blur. */
export const presetBackgroundSchema = z.discriminatedUnion("kind", [gradient, solid, blur]);

export const presetStyleSchema = styleSchema
  .omit({ version: true, background: true })
  .extend({ background: presetBackgroundSchema });

export const presetSchema = z
  .object({
    $schema: z.string().optional(),
    format: z.literal(PRESET_FORMAT),
    version: z.literal(1),
    name: z.string().trim().min(1).max(60),
    description: z.string().trim().max(200).optional(),
    style: presetStyleSchema,
    export: exportSettingsSchema.optional(),
  })
  .strict();

export type Preset = z.infer<typeof presetSchema>;
export type PresetStyle = z.infer<typeof presetStyleSchema>;

/** A deep copy of plain data; unlike structuredClone it also takes Vue's reactive proxies. */
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** The style a preset gives a project. */
export function presetToStyle(preset: Preset): ProjectStyle {
  return { version: 1, ...clone(preset.style) };
}

/** A preset from the look of a project. An image background becomes the blurred recording. */
export function styleToPreset(
  style: ProjectStyle,
  name: string,
  options: { description?: string; export?: ExportSettings } = {},
): Preset {
  const { version: _version, background, ...rest } = clone(style);
  const portable =
    background.kind === "image" ? { kind: "blur" as const, amount: 0.6 } : background;
  return presetSchema.parse({
    $schema: PRESET_SCHEMA_URL,
    format: PRESET_FORMAT,
    version: 1,
    name,
    ...(options.description ? { description: options.description } : {}),
    style: { ...rest, background: portable },
    ...(options.export ? { export: options.export } : {}),
  });
}

/** A preset as the text of a `.json` file, keys in a stable order. */
export function presetToJson(preset: Preset): string {
  return `${JSON.stringify({ $schema: PRESET_SCHEMA_URL, ...preset }, null, 2)}\n`;
}

export type PresetParse = { ok: true; preset: Preset } | { ok: false; error: string };

/** Reads a preset file; a readable message for anything that is not a valid preset. */
export function parsePresetJson(text: string): PresetParse {
  if (text.length > MAX_PRESET_BYTES)
    return { ok: false, error: "That file is too big for a preset." };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file is not JSON." };
  }
  if (
    typeof raw !== "object" ||
    raw === null ||
    (raw as { format?: unknown }).format !== PRESET_FORMAT
  ) {
    return { ok: false, error: "That file is not a FrameCraft preset." };
  }
  if ((raw as { version?: unknown }).version !== 1) {
    return { ok: false, error: "That preset was made by a newer FrameCraft." };
  }
  const result = presetSchema.safeParse(raw);
  if (result.success) return { ok: true, preset: result.data };
  const issue = result.error.issues[0];
  const where = issue?.path.length ? issue.path.join(".") : "the file";
  return { ok: false, error: `The preset is not valid: ${where}: ${issue?.message ?? "unknown"}.` };
}

/** `YouTube 1080p` → `youtube-1080p.framecraft.json`. */
export function presetFileName(preset: Preset): string {
  const slug = preset.name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .slice(0, 60);
  return `${slug || "preset"}.framecraft.json`;
}
