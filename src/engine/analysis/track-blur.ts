import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import type { BlurBox, BlurKey } from "../timeline/blur";
import { toGray, trackPath, type GrayFrame } from "./box-tracker";

/** Frames per second a blur region is followed at; the box glides between them. */
export const BLUR_TRACK_FPS = 10;
/** Height the frames are decoded at: enough detail to lock on to text, quick to search. */
const TRACK_HEIGHT = 540;

export interface BlurTrackRequest {
  /** The region's time range, in seconds of the source. */
  from: number;
  to: number;
  /** When and where the user placed the box (fractions of the frame). */
  at: number;
  box: BlurBox;
}

/**
 * Decodes the region's stretch of the recording (WebCodecs through Mediabunny) and follows the box from where
 * the user placed it, forwards and backwards. Runs in a worker. Returns one key per decoded frame.
 */
export async function trackBlur(
  screen: Blob,
  request: BlurTrackRequest,
  options: { onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<BlurKey[]> {
  const input = new Input({ source: new BlobSource(screen), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) return [];
    const dw = await video.getDisplayWidth();
    const dh = await video.getDisplayHeight();
    const height = Math.min(dh, TRACK_HEIGHT);
    const width = Math.max(2, Math.round((dw * height) / dh / 2) * 2);
    const sink = new CanvasSink(video, { width, height, fit: "fill", poolSize: 1 });
    const count = Math.max(1, Math.floor((request.to - request.from) * BLUR_TRACK_FPS) + 1);
    const times = Array.from({ length: count }, (_, i) =>
      Math.min(request.to, request.from + i / BLUR_TRACK_FPS),
    );
    const frames: GrayFrame[] = [];
    let i = 0;
    for await (const wrapped of sink.canvasesAtTimestamps(times)) {
      if (options.signal?.aborted) throw new DOMException("Cancelled.", "AbortError");
      const t = times[i] ?? 0;
      i += 1;
      if (!wrapped) continue;
      const ctx = (wrapped.canvas as OffscreenCanvas).getContext("2d", {
        willReadFrequently: true,
      });
      if (!ctx) continue;
      frames.push({ t, gray: toGray(ctx.getImageData(0, 0, width, height).data, width, height) });
      if (i % 5 === 0) options.onProgress?.(i, count);
    }
    if (frames.length === 0) return [];
    // Start from the decoded frame nearest to where the user placed the box.
    let start = 0;
    for (let k = 1; k < frames.length; k++) {
      if (
        Math.abs((frames[k]?.t ?? 0) - request.at) < Math.abs((frames[start]?.t ?? 0) - request.at)
      )
        start = k;
    }
    const path = trackPath(frames, width, height, start, {
      x: request.box.x * width,
      y: request.box.y * height,
      width: request.box.width * width,
      height: request.box.height * height,
    });
    options.onProgress?.(count, count);
    return path.map((p) => ({
      t: p.t,
      x: p.box.x / width,
      y: p.box.y / height,
      width: p.box.width / width,
      height: p.box.height / height,
    }));
  } finally {
    input.dispose();
  }
}
