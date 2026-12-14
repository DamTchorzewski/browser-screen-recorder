import { z } from "zod";

/**
 * The look of a project: everything the compositor draws around the recording. Lengths are in **points**: one
 * point is 1/1080 of the output's shorter side, so a style looks the same at 720p, 1080p and 4K and on a 9:16
 * Short. The inspector shows points as pixels at 1080p.
 */

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i, "a colour like #1a2b3c");

export const ASPECTS = ["source", "16:9", "9:16", "1:1", "4:5"] as const;
export type Aspect = (typeof ASPECTS)[number];

export const CAMERA_POSITIONS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export type CameraPosition = (typeof CAMERA_POSITIONS)[number];

export const CAMERA_SHAPES = ["circle", "rounded", "square"] as const;
export type CameraShape = (typeof CAMERA_SHAPES)[number];

export const backgroundSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("gradient"),
    from: hexColor,
    to: hexColor,
    /** Degrees, CSS convention: 0 points up, 90 points right. */
    angle: z.number().min(0).max(360),
  }),
  z.object({ kind: z.literal("solid"), color: hexColor }),
  /** An image chosen by the user, stored in the `assets` table under this id. */
  z.object({ kind: z.literal("image"), assetId: z.string().min(1) }),
  /** The recording itself, enlarged and blurred: a wallpaper that always matches. */
  z.object({ kind: z.literal("blur"), amount: z.number().min(0).max(1) }),
]);
export type Background = z.infer<typeof backgroundSchema>;

export const styleSchema = z.object({
  version: z.literal(1),
  aspect: z.enum(ASPECTS),
  background: backgroundSchema,
  /** Space between the output edge and the window, in points. */
  padding: z.number().min(0).max(300),
  /** Corner radius of the window, in points. */
  radius: z.number().min(0).max(120),
  shadow: z.object({
    /** Blur size in points; 0 turns the shadow off. */
    size: z.number().min(0).max(160),
    opacity: z.number().min(0).max(1),
  }),
  camera: z.object({
    visible: z.boolean(),
    position: z.enum(CAMERA_POSITIONS),
    shape: z.enum(CAMERA_SHAPES),
    /** Diameter (or side) in points. */
    size: z.number().min(80).max(540),
  }),
});
export type ProjectStyle = z.infer<typeof styleSchema>;

/** Built-in gradients, named after the light they evoke. The first is the default of a new project. */
export const GRADIENTS = [
  { name: "Safelight", from: "#f6b24a", to: "#b1365b", angle: 135 },
  { name: "Darkroom", from: "#1b2a44", to: "#05070c", angle: 160 },
  { name: "Cyanotype", from: "#2c6ea8", to: "#0b2140", angle: 135 },
  { name: "Fixer", from: "#3fb68b", to: "#0f4c5c", angle: 120 },
  { name: "Contact sheet", from: "#eef1f4", to: "#b7c2cc", angle: 180 },
  { name: "Tungsten", from: "#ffcf8a", to: "#e2604a", angle: 45 },
  { name: "Magenta filter", from: "#d65db1", to: "#4b2a8a", angle: 150 },
  { name: "Leader", from: "#2a2a2a", to: "#0a0a0a", angle: 180 },
] as const;

export function defaultStyle(): ProjectStyle {
  const first = GRADIENTS[0];
  return {
    version: 1,
    aspect: "16:9",
    background: { kind: "gradient", from: first.from, to: first.to, angle: first.angle },
    padding: 96,
    radius: 18,
    shadow: { size: 60, opacity: 0.45 },
    camera: { visible: true, position: "bottom-right", shape: "circle", size: 240 },
  };
}

/** A stored style, repaired: anything that does not validate falls back to the default, field by field. */
export function parseStyle(value: unknown): ProjectStyle {
  const whole = styleSchema.safeParse(value);
  if (whole.success) return whole.data;
  const base = defaultStyle();
  if (typeof value !== "object" || value === null) return base;
  const v = value as Record<string, unknown>;
  const pick = <T>(schema: z.ZodType<T>, raw: unknown, fallback: T): T => {
    const r = schema.safeParse(raw);
    return r.success ? r.data : fallback;
  };
  const shape = styleSchema.shape;
  return {
    version: 1,
    aspect: pick(shape.aspect, v.aspect, base.aspect),
    background: pick(shape.background, v.background, base.background),
    padding: pick(shape.padding, v.padding, base.padding),
    radius: pick(shape.radius, v.radius, base.radius),
    shadow: pick(shape.shadow, v.shadow, base.shadow),
    camera: pick(shape.camera, v.camera, base.camera),
  };
}
