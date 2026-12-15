/// <reference lib="webworker" />
import { analyseCursor } from "@/engine/analysis/analyse";
import { trackBlur, type BlurTrackRequest } from "@/engine/analysis/track-blur";
import type { CursorTrack } from "@/engine/analysis/track";
import type { BlurKey } from "@/engine/timeline/blur";

/** Finding the cursor and following blur regions decode the recording: they run here, off the main thread. */
declare const self: DedicatedWorkerGlobalScope;

export type ToAnalysis =
  | { type: "start"; screen: Blob; duration: number }
  | { type: "track-blur"; screen: Blob; request: BlurTrackRequest }
  | { type: "cancel" };
export type FromAnalysis =
  | { type: "progress"; done: number; total: number }
  | { type: "done"; track: CursorTrack | null }
  | { type: "blur-done"; keys: BlurKey[] }
  | { type: "error"; message: string };

let controller: AbortController | null = null;

function progress(done: number, total: number): void {
  self.postMessage({ type: "progress", done, total } satisfies FromAnalysis);
}

self.onmessage = async (event: MessageEvent<ToAnalysis>) => {
  const message = event.data;
  if (message.type === "cancel") {
    controller?.abort();
    return;
  }
  controller = new AbortController();
  try {
    if (message.type === "track-blur") {
      const keys = await trackBlur(message.screen, message.request, {
        signal: controller.signal,
        onProgress: progress,
      });
      self.postMessage({ type: "blur-done", keys } satisfies FromAnalysis);
      return;
    }
    const track = await analyseCursor(message.screen, message.duration, {
      signal: controller.signal,
      onProgress: progress,
    });
    self.postMessage({ type: "done", track } satisfies FromAnalysis);
  } catch (e) {
    self.postMessage({
      type: "error",
      message: e instanceof Error ? e.message : "The recording could not be read.",
    } satisfies FromAnalysis);
  }
};
