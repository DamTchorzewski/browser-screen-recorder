import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";
import { buildTrack, type CursorTrack } from "./track";
import { CursorTracker, type TrackerFrame } from "./tracker";

/** Frames per second the cursor is looked for in: enough for its path; the drawn cursor is interpolated. */
export const ANALYSIS_FPS = 10;

/** Analysed height: 720 p, or half of a taller recording, so a cursor at 100 % on a 4K screen is still ~10 px. */
export function analysisSize(width: number, height: number): { width: number; height: number } {
  const h = Math.min(height, Math.max(720, Math.round(height / 2)));
  return { width: Math.round((width * h) / height / 2) * 2, height: h };
}

/**
 * Decodes a screen recording at the analysis size and frame rate (WebCodecs through Mediabunny) and tracks
 * the cursor in it. Runs in a worker. Null when there is no cursor to speak of in the recording.
 */
export async function analyseCursor(
  screen: Blob,
  durationSeconds: number,
  options: { onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<CursorTrack | null> {
  const input = new Input({ source: new BlobSource(screen), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) return null;
    const size = analysisSize(await video.getDisplayWidth(), await video.getDisplayHeight());
    const tracker = new CursorTracker(size.width, size.height, await video.getDisplayHeight());
    const sink = new CanvasSink(video, { ...size, fit: "fill", poolSize: 1 });
    const total = Math.max(1, Math.floor(durationSeconds * ANALYSIS_FPS));
    const times = Array.from({ length: total }, (_, i) => i / ANALYSIS_FPS);
    const frames: TrackerFrame[] = [];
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
      frames.push(tracker.push(t, ctx.getImageData(0, 0, size.width, size.height).data));
      if (i % 10 === 0) options.onProgress?.(i, total);
    }
    options.onProgress?.(total, total);
    return buildTrack(frames, size.width, size.height, (s) => tracker.cursorHeight(s));
  } finally {
    input.dispose();
  }
}
