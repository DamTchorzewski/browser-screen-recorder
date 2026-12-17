import type { Aspect, ProjectStyle } from "./style";

export interface Size {
  width: number;
  height: number;
}

/** A rectangle in output pixels, origin at the top left. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where everything goes in one output frame. All lengths are output pixels. */
export interface FrameLayout {
  output: Size;
  /** The recording, fitted inside the padding with its own aspect ratio. */
  window: Rect;
  radius: number;
  shadow: { blur: number; offsetY: number; opacity: number };
  /** The bubble, its corner radius and the width of its ring (0: no ring), drawn outside the rect. */
  camera: { rect: Rect; radius: number; ring: number } | null;
}

/** The ratio of each aspect preset; `source` keeps the recording's own. */
const RATIOS: Record<Exclude<Aspect, "source">, number> = {
  "16:9": 16 / 9,
  "9:16": 9 / 16,
  "1:1": 1,
  "4:5": 4 / 5,
};

/** Room between the camera bubble and the output edge, in points. */
const CAMERA_MARGIN = 40;

/** Rounds to an even number of pixels (H.264 needs even dimensions), at least 2. */
function even(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2);
}

/**
 * The output frame size for an aspect preset. The shorter side is `shortSide` pixels (1080 by default), so a
 * 16:9 frame is 1920 × 1080 and a 9:16 Short is 1080 × 1920. `source` keeps the recording's ratio.
 */
export function outputSize(aspect: Aspect, source: Size, shortSide = 1080): Size {
  const ratio = aspect === "source" ? source.width / Math.max(1, source.height) : RATIOS[aspect];
  return ratio >= 1
    ? { width: even(shortSide * ratio), height: even(shortSide) }
    : { width: even(shortSide), height: even(shortSide / ratio) };
}

/** Scales `inner` to the largest size that fits in `outer` without changing its ratio, centred. */
export function fitContain(inner: Size, outer: Rect): Rect {
  if (inner.width <= 0 || inner.height <= 0 || outer.width <= 0 || outer.height <= 0) {
    return { x: outer.x + outer.width / 2, y: outer.y + outer.height / 2, width: 0, height: 0 };
  }
  const scale = Math.min(outer.width / inner.width, outer.height / inner.height);
  const width = inner.width * scale;
  const height = inner.height * scale;
  return {
    x: outer.x + (outer.width - width) / 2,
    y: outer.y + (outer.height - height) / 2,
    width,
    height,
  };
}

/** Scales `inner` to cover `outer` completely (the rest is cropped), centred. */
export function fitCover(inner: Size, outer: Rect): Rect {
  if (inner.width <= 0 || inner.height <= 0) return { ...outer };
  const scale = Math.max(outer.width / inner.width, outer.height / inner.height);
  const width = inner.width * scale;
  const height = inner.height * scale;
  return {
    x: outer.x + (outer.width - width) / 2,
    y: outer.y + (outer.height - height) / 2,
    width,
    height,
  };
}

/**
 * Lays out one frame: the window inside the padding, its radius and shadow, and the camera bubble in its
 * corner. Pure and resolution independent: the preview and the export call it with their own output size.
 */
export function computeLayout(
  style: ProjectStyle,
  source: Size,
  output: Size,
  camera: Size | null,
): FrameLayout {
  const pt = Math.min(output.width, output.height) / 1080;
  // The padding never eats more than 40 % of either side, so the window stays visible on any aspect.
  const padX = Math.min(style.padding * pt, output.width * 0.4);
  const padY = Math.min(style.padding * pt, output.height * 0.4);
  const window = fitContain(source, {
    x: padX,
    y: padY,
    width: output.width - 2 * padX,
    height: output.height - 2 * padY,
  });
  const radius = Math.min(style.radius * pt, window.width / 2, window.height / 2);
  const blur = style.shadow.size * pt;

  let cam: FrameLayout["camera"] = null;
  if (style.camera.visible && camera && camera.width > 0 && camera.height > 0) {
    const side = Math.min(style.camera.size * pt, output.width * 0.6, output.height * 0.6);
    const margin = CAMERA_MARGIN * pt;
    const left = style.camera.position.endsWith("left");
    const top = style.camera.position.startsWith("top");
    const rect = {
      x: left ? margin : output.width - margin - side,
      y: top ? margin : output.height - margin - side,
      width: side,
      height: side,
    };
    const camRadius =
      style.camera.shape === "circle"
        ? side / 2
        : style.camera.shape === "rounded"
          ? side * 0.22
          : 0;
    cam = {
      rect,
      radius: camRadius,
      ring: style.camera.ring !== false ? Math.max(2, side * 0.035) : 0,
    };
  }

  return {
    output,
    window,
    radius,
    shadow: { blur, offsetY: blur * 0.35, opacity: blur > 0 ? style.shadow.opacity : 0 },
    camera: cam,
  };
}

/** The part of a square-cropped camera frame to sample: the centred square of the camera image, in 0..1 UV. */
export function cameraCrop(camera: Size): Rect {
  if (camera.width >= camera.height) {
    const w = camera.height / camera.width;
    return { x: (1 - w) / 2, y: 0, width: w, height: 1 };
  }
  const h = camera.width / camera.height;
  return { x: 0, y: (1 - h) / 2, width: 1, height: h };
}
