import { cameraCrop, computeLayout, fitCover, type FrameLayout, type Size } from "./layout";
import { FRAGMENT_SHADER, VERTEX_SHADER } from "./shaders";
import type { ProjectStyle } from "./style";
import type { CursorSprite } from "../analysis/cursor-sprite";
import { followFocus, zoomView, type ZoomState } from "../timeline/edit";
import { MAX_BLURS, type BlurState } from "../timeline/blur";

/** Anything WebGL can upload as a texture: a playing video, a decoded VideoFrame, an ImageBitmap. */
export type FrameSource = TexImageSource;

/**
 * A track to draw: its natural size and the current frame. `source: null` draws the frame uploaded last (a
 * video that is still seeking), so the picture never flashes black.
 */
export interface TrackFrame {
  source: FrameSource | null;
  size: Size;
}

/** The cursor at this frame; positions are fractions of the recording's frame. */
export interface CursorInput {
  /** The hotspot of the cursor to draw, or null to draw none. */
  at: { x: number; y: number } | null;
  /** Height of the drawn arrow, as a fraction of the recording's height. */
  height: number;
  /** The recorded cursor to paint out, or null to leave the recording as it is. */
  hide: { x: number; y: number; width: number; height: number } | null;
  /** A click being highlighted, with how far along it is (0..1). */
  click: { x: number; y: number; progress: number } | null;
}

/** One frame to draw: the style and the recorded tracks (null when a track does not exist). */
export interface FrameInput {
  style: ProjectStyle;
  screen: TrackFrame | null;
  camera: TrackFrame | null;
  /** The zoom at this moment; no zoom when missing. */
  zoom?: ZoomState;
  /** The cursor at this moment; the recording is drawn as it is when missing. */
  cursor?: CursorInput;
  /** Cursor follow: the point a zoom looks at instead of its aim (fraction of the recording's frame). */
  follow?: { x: number; y: number } | null;
  /** Smart Blur regions at this moment (fractions of the recording's frame). */
  blurs?: BlurState[];
}

export class CompositorError extends Error {}

const UNIFORMS = [
  "u_output",
  "u_view",
  "u_bgKind",
  "u_from",
  "u_to",
  "u_angle",
  "u_bgImage",
  "u_bgRect",
  "u_blurLod",
  "u_screen",
  "u_hasScreen",
  "u_window",
  "u_radius",
  "u_shadowBlur",
  "u_shadowOffset",
  "u_shadowOpacity",
  "u_hide",
  "u_hideBox",
  "u_hasCursor",
  "u_cursor",
  "u_cursorRect",
  "u_click",
  "u_blurCount",
  "u_blurBox",
  "u_blurMode",
  "u_camera",
  "u_hasCamera",
  "u_cam",
  "u_camRadius",
  "u_camCrop",
  "u_camRing",
] as const;
type Uniform = (typeof UNIFORMS)[number];

/** `#f6b24a` → [0.96, 0.70, 0.29]. */
export function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * The WebGL2 renderer of FrameCraft. One `render` call draws one finished frame from the project style and the
 * current video frames; the editor preview and the export (on an OffscreenCanvas in a worker) both use it, so
 * the preview is exactly what gets exported. No DOM access beyond the canvas it is given.
 */
export class Compositor {
  private readonly gl: WebGL2RenderingContext;
  private program!: WebGLProgram;
  private uniforms!: Record<Uniform, WebGLUniformLocation | null>;
  private textures!: {
    screen: WebGLTexture;
    camera: WebGLTexture;
    background: WebGLTexture;
    cursor: WebGLTexture;
  };
  private cursorSprite: CursorSprite | null = null;
  private cursorDirty = false;
  private backgroundImage: { source: FrameSource; size: Size } | null = null;
  private backgroundDirty = false;
  private lost = false;

  constructor(
    private readonly canvas: HTMLCanvasElement | OffscreenCanvas,
    options: { preserveDrawingBuffer?: boolean } = {},
  ) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new CompositorError("This browser cannot draw with WebGL 2.");
    this.gl = gl;
    canvas.addEventListener("webglcontextlost", this.onLost);
    canvas.addEventListener("webglcontextrestored", this.onRestored);
    this.init();
  }

  /** True when the GPU context is gone (driver reset); it comes back by itself, the next render redraws. */
  get isLost(): boolean {
    return this.lost;
  }

  private readonly onLost = (event: Event): void => {
    event.preventDefault();
    this.lost = true;
  };

  private readonly onRestored = (): void => {
    this.lost = false;
    this.init();
    this.backgroundDirty = this.backgroundImage !== null;
    this.cursorDirty = this.cursorSprite !== null;
  };

  private init(): void {
    const gl = this.gl;
    const vs = this.compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = this.compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new CompositorError(`Shader link failed: ${gl.getProgramInfoLog(program) ?? ""}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.program = program;
    this.uniforms = Object.fromEntries(
      UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
    ) as Record<Uniform, WebGLUniformLocation | null>;
    this.textures = {
      screen: this.createTexture(true),
      camera: this.createTexture(true),
      background: this.createTexture(false),
      cursor: this.createTexture(false),
    };
    gl.useProgram(program);
    gl.uniform1i(this.uniforms.u_screen, 0);
    gl.uniform1i(this.uniforms.u_camera, 1);
    gl.uniform1i(this.uniforms.u_bgImage, 2);
    gl.uniform1i(this.uniforms.u_cursor, 3);
    // The full-frame triangle needs no buffers, but WebGL wants a vertex array bound.
    gl.bindVertexArray(gl.createVertexArray());
  }

  private compile(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) throw new CompositorError("Could not create a shader.");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new CompositorError(`Shader compile failed: ${gl.getShaderInfoLog(shader) ?? ""}`);
    }
    return shader;
  }

  private createTexture(mipmaps: boolean): WebGLTexture {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // A 1 × 1 black pixel until the first frame arrives.
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 255]),
    );
    return texture;
  }

  private upload(unit: number, texture: WebGLTexture, source: FrameSource, mipmaps: boolean): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    // Mipmaps keep a big recording sharp (not shimmering) when drawn small, and feed the blurred background.
    if (mipmaps) gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** The image behind the window when the background is `image`; null clears it. */
  setBackgroundImage(image: { source: FrameSource; size: Size } | null): void {
    this.backgroundImage = image;
    this.backgroundDirty = image !== null;
  }

  /** The image of the drawn cursor (from `cursorSprite`); set once, or when its colour changes. */
  setCursorSprite(sprite: CursorSprite): void {
    this.cursorSprite = sprite;
    this.cursorDirty = true;
  }

  /** Sets the drawing buffer size (output pixels). */
  resize(size: Size): void {
    if (this.canvas.width !== size.width) this.canvas.width = size.width;
    if (this.canvas.height !== size.height) this.canvas.height = size.height;
  }

  /** Draws one frame at the canvas size and returns its layout (the editor overlays use it). */
  render(input: FrameInput): FrameLayout {
    const gl = this.gl;
    const output = { width: this.canvas.width, height: this.canvas.height };
    const sourceSize = input.screen?.size ?? { width: 16, height: 9 };
    const layout = computeLayout(input.style, sourceSize, output, input.camera?.size ?? null);
    if (this.lost) return layout;

    const u = this.uniforms;
    gl.viewport(0, 0, output.width, output.height);
    gl.useProgram(this.program);
    gl.uniform2f(u.u_output, output.width, output.height);
    const win = layout.window;
    const follow = input.follow
      ? {
          x: (win.x + input.follow.x * win.width) / output.width,
          y: (win.y + input.follow.y * win.height) / output.height,
        }
      : null;
    const view = zoomView(followFocus(input.zoom ?? { scale: 1, x: 0.5, y: 0.5 }, follow));
    gl.uniform4f(
      u.u_view,
      view.x * output.width,
      view.y * output.height,
      view.width * output.width,
      view.height * output.height,
    );

    if (input.screen?.source) this.upload(0, this.textures.screen, input.screen.source, true);
    gl.uniform1i(u.u_hasScreen, input.screen ? 1 : 0);
    gl.uniform4f(
      u.u_window,
      layout.window.x,
      layout.window.y,
      layout.window.width,
      layout.window.height,
    );
    gl.uniform1f(u.u_radius, layout.radius);
    gl.uniform1f(u.u_shadowBlur, layout.shadow.blur);
    gl.uniform1f(u.u_shadowOffset, layout.shadow.offsetY);
    gl.uniform1f(u.u_shadowOpacity, layout.shadow.opacity);

    const bg = input.style.background;
    const full = { x: 0, y: 0, width: output.width, height: output.height };
    switch (bg.kind) {
      case "gradient":
        gl.uniform1i(u.u_bgKind, 0);
        gl.uniform3f(u.u_from, ...hexToRgb(bg.from));
        gl.uniform3f(u.u_to, ...hexToRgb(bg.to));
        gl.uniform1f(u.u_angle, (bg.angle * Math.PI) / 180);
        break;
      case "solid":
        gl.uniform1i(u.u_bgKind, 1);
        gl.uniform3f(u.u_from, ...hexToRgb(bg.color));
        break;
      case "image": {
        const image = this.backgroundImage;
        if (!image) {
          gl.uniform1i(u.u_bgKind, 1);
          gl.uniform3f(u.u_from, 0.08, 0.1, 0.14);
          break;
        }
        if (this.backgroundDirty) {
          this.upload(2, this.textures.background, image.source, false);
          this.backgroundDirty = false;
        }
        const cover = fitCover(image.size, full);
        gl.uniform1i(u.u_bgKind, 2);
        gl.uniform4f(u.u_bgRect, cover.x, cover.y, cover.width, cover.height);
        break;
      }
      case "blur": {
        const cover = fitCover(sourceSize, full);
        gl.uniform1i(u.u_bgKind, 3);
        gl.uniform4f(u.u_bgRect, cover.x, cover.y, cover.width, cover.height);
        // The blur radius follows the output size, so it looks the same in the preview and the export.
        const scale = Math.max(1, sourceSize.width / Math.max(1, cover.width));
        gl.uniform1f(u.u_blurLod, Math.log2(scale) + 2 + bg.amount * 4);
        break;
      }
    }

    this.setCursorUniforms(input, layout);
    this.setBlurUniforms(input.blurs ?? []);

    const cam = layout.camera;
    if (cam && input.camera) {
      if (input.camera.source) this.upload(1, this.textures.camera, input.camera.source, true);
      const crop = cameraCrop(input.camera.size);
      gl.uniform1i(u.u_hasCamera, 1);
      gl.uniform4f(u.u_cam, cam.rect.x, cam.rect.y, cam.rect.width, cam.rect.height);
      gl.uniform1f(u.u_camRadius, cam.radius);
      gl.uniform1f(u.u_camRing, cam.ring);
      gl.uniform4f(u.u_camCrop, crop.x, crop.y, crop.width, crop.height);
    } else {
      gl.uniform1i(u.u_hasCamera, 0);
    }

    // Texture units stay bound to their textures for the draw.
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.screen);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.camera);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.background);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.textures.cursor);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return layout;
  }

  private readonly blurBoxes = new Float32Array(MAX_BLURS * 4);
  private readonly blurModes = new Float32Array(MAX_BLURS * 2);

  private setBlurUniforms(blurs: BlurState[]): void {
    const gl = this.gl;
    const count = Math.min(MAX_BLURS, blurs.length);
    for (let i = 0; i < count; i++) {
      const b = blurs[i];
      if (!b) continue;
      this.blurBoxes.set([b.x, b.y, b.width, b.height], i * 4);
      // Pixelate: cells of 0.6 % to 3 % of the height; blur: a reach of 1.2 % to 5 %.
      const size = b.mode === "pixelate" ? 0.006 + 0.024 * b.strength : 0.012 + 0.038 * b.strength;
      this.blurModes.set([b.mode === "pixelate" ? 1 : 0, size], i * 2);
    }
    gl.uniform1i(this.uniforms.u_blurCount, count);
    gl.uniform4fv(this.uniforms.u_blurBox, this.blurBoxes);
    gl.uniform2fv(this.uniforms.u_blurMode, this.blurModes);
  }

  private setCursorUniforms(input: FrameInput, layout: FrameLayout): void {
    const gl = this.gl;
    const u = this.uniforms;
    const c = input.cursor;
    const w = layout.window;
    if (this.cursorDirty && this.cursorSprite) {
      const sprite = this.cursorSprite;
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.cursor);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        sprite.width,
        sprite.height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        sprite.data,
      );
      this.cursorDirty = false;
    }
    gl.uniform1i(u.u_hide, c?.hide ? 1 : 0);
    if (c?.hide) gl.uniform4f(u.u_hideBox, c.hide.x, c.hide.y, c.hide.width, c.hide.height);
    const sprite = this.cursorSprite;
    if (c?.at && sprite) {
      // The sprite is scaled so its arrow is as tall as asked; the hotspot lands on the point.
      const px = (c.height * w.height) / sprite.arrowHeight;
      const hx = w.x + c.at.x * w.width;
      const hy = w.y + c.at.y * w.height;
      gl.uniform1i(u.u_hasCursor, 1);
      gl.uniform4f(
        u.u_cursorRect,
        hx - sprite.hotspot.x * px,
        hy - sprite.hotspot.y * px,
        sprite.width * px,
        sprite.height * px,
      );
    } else {
      gl.uniform1i(u.u_hasCursor, 0);
    }
    if (c?.click) {
      const size = c.height * w.height;
      const t = c.click.progress;
      // The ring grows quickly and fades: ease out.
      const grow = 1 - (1 - t) ** 3;
      gl.uniform4f(
        u.u_click,
        w.x + c.click.x * w.width,
        w.y + c.click.y * w.height,
        size * (0.35 + 0.9 * grow),
        0.85 * (1 - t),
      );
    } else {
      gl.uniform4f(u.u_click, 0, 0, 0, 0);
    }
  }

  dispose(): void {
    const gl = this.gl;
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    gl.deleteTexture(this.textures.screen);
    gl.deleteTexture(this.textures.camera);
    gl.deleteTexture(this.textures.background);
    gl.deleteTexture(this.textures.cursor);
    gl.deleteProgram(this.program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
