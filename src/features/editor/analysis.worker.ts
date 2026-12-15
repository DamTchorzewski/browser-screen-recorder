/// <reference lib="webworker" />
import { analyseCursor } from "@/engine/analysis/analyse";
import type { CursorTrack } from "@/engine/analysis/track";

/** Finding the cursor decodes the whole recording: it runs here, off the main thread. */
declare const self: DedicatedWorkerGlobalScope;

export type ToAnalysis = { type: "start"; screen: Blob; duration: number } | { type: "cancel" };
export type FromAnalysis =
  | { type: "progress"; done: number; total: number }
  | { type: "done"; track: CursorTrack | null }
  | { type: "error"; message: string };

let controller: AbortController | null = null;

self.onmessage = async (event: MessageEvent<ToAnalysis>) => {
  const message = event.data;
  if (message.type === "cancel") {
    controller?.abort();
    return;
  }
  controller = new AbortController();
  try {
    const track = await analyseCursor(message.screen, message.duration, {
      signal: controller.signal,
      onProgress: (done, total) => {
        self.postMessage({ type: "progress", done, total } satisfies FromAnalysis);
      },
    });
    self.postMessage({ type: "done", track } satisfies FromAnalysis);
  } catch (e) {
    self.postMessage({
      type: "error",
      message: e instanceof Error ? e.message : "The recording could not be read.",
    } satisfies FromAnalysis);
  }
};
