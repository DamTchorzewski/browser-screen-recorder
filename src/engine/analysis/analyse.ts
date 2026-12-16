import { ALL_FORMATS, AudioSampleSink, BlobSource, CanvasSink, Input } from "mediabunny";
import { ACTIVITY_STEP, motionBetween, rms, toGrey } from "./quiet";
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

/** Width the screen is shrunk to for the motion measure: enough to see a typed line, cheap to compare. */
const ACTIVITY_WIDTH = 320;

/**
 * The activity of a recording for "Cut quiet parts": the share of the screen that changed and the loudness of
 * the sound, one value per ACTIVITY_STEP seconds (quiet.ts). `sound` is null when the recording has no audio.
 */
export async function analyseActivity(
  screen: Blob,
  durationSeconds: number,
  options: { onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<{ motion: number[]; sound: number[] | null }> {
  const input = new Input({ source: new BlobSource(screen), formats: ALL_FORMATS });
  try {
    const total = Math.max(1, Math.floor(durationSeconds / ACTIVITY_STEP));
    const motion = new Array<number>(total).fill(1);
    const video = await input.getPrimaryVideoTrack();
    if (video) {
      const w = await video.getDisplayWidth();
      const h = await video.getDisplayHeight();
      const width = Math.min(ACTIVITY_WIDTH, w);
      const size = { width, height: Math.max(2, Math.round((h * width) / w / 2) * 2) };
      const sink = new CanvasSink(video, { ...size, fit: "fill", poolSize: 1 });
      // One frame at each sample's end: motion[i] compares it with the frame at its start.
      const times = Array.from({ length: total + 1 }, (_, i) => i * ACTIVITY_STEP);
      let previous: Uint8Array | null = null;
      let i = 0;
      for await (const wrapped of sink.canvasesAtTimestamps(times)) {
        if (options.signal?.aborted) throw new DOMException("Cancelled.", "AbortError");
        const index = i;
        i += 1;
        if (!wrapped) continue;
        const ctx = (wrapped.canvas as OffscreenCanvas).getContext("2d", {
          willReadFrequently: true,
        });
        if (!ctx) continue;
        const grey = toGrey(ctx.getImageData(0, 0, size.width, size.height).data);
        if (previous && index >= 1) motion[index - 1] = motionBetween(previous, grey);
        previous = grey;
        if (i % 10 === 0) options.onProgress?.(Math.min(i, total), total);
      }
    }

    let sound: number[] | null = null;
    const audio = await input.getPrimaryAudioTrack();
    if (audio) {
      const sums = new Array<number>(total).fill(0);
      const counts = new Array<number>(total).fill(0);
      for await (const sample of new AudioSampleSink(audio).samples()) {
        if (options.signal?.aborted) {
          sample.close();
          throw new DOMException("Cancelled.", "AbortError");
        }
        const pcm = new Float32Array(sample.numberOfFrames);
        sample.copyTo(pcm, { planeIndex: 0, format: "f32-planar" });
        const index = Math.floor(sample.timestamp / ACTIVITY_STEP);
        sample.close();
        if (index < 0 || index >= total) continue;
        const level = rms(pcm);
        sums[index] = (sums[index] ?? 0) + level * level * pcm.length;
        counts[index] = (counts[index] ?? 0) + pcm.length;
      }
      sound = sums.map((s, k) => ((counts[k] ?? 0) > 0 ? Math.sqrt(s / (counts[k] ?? 1)) : 0));
    }
    options.onProgress?.(total, total);
    return { motion, sound };
  } finally {
    input.dispose();
  }
}
