import { applyPalette, GIFEncoder, quantize } from "gifenc";

/**
 * GIF frame delays in milliseconds. GIF stores delays in 1/100 s, so each delay is the rounded difference of the
 * rounded frame times: the total stays exact instead of drifting by the rounding of every frame.
 */
export function gifDelays(frames: number, fps: number): number[] {
  return Array.from(
    { length: frames },
    (_, i) => (Math.round(((i + 1) * 100) / fps) - Math.round((i * 100) / fps)) * 10,
  );
}

/** Writes RGBA frames into an animated GIF that loops forever, with a palette per frame. */
export class GifWriter {
  private readonly encoder = GIFEncoder();
  private index = 0;

  constructor(
    private readonly width: number,
    private readonly height: number,
    private readonly delays: number[],
  ) {}

  addFrame(rgba: Uint8ClampedArray): void {
    const palette = quantize(rgba, 256, { format: "rgb565" });
    const indexed = applyPalette(rgba, palette, "rgb565");
    this.encoder.writeFrame(indexed, this.width, this.height, {
      palette,
      delay: this.delays[this.index] ?? 100,
      repeat: 0,
    });
    this.index += 1;
  }

  finish(): Blob {
    this.encoder.finish();
    return new Blob([this.encoder.bytes() as Uint8Array<ArrayBuffer>], { type: "image/gif" });
  }
}
