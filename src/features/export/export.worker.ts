/// <reference lib="webworker" />
import { ExportError, runExport, type ExportSink } from "@/engine/codec/export-job";
import type { FromWorker, ToWorker } from "./protocol";

/**
 * The export runs here, off the main thread: decoding, the WebGL compositor on an OffscreenCanvas, encoding and
 * muxing. A video is written straight to a file in the origin private file system, so a long 4K export never has
 * to fit in memory; the finished file is handed back as a disk-backed File.
 */
declare const self: DedicatedWorkerGlobalScope;

let controller: AbortController | null = null;

function post(message: FromWorker): void {
  self.postMessage(message);
}

/** A fresh file in OPFS `exports/` (the previous export is replaced) as a positioned writable stream. */
async function opfsSink(extension: string): Promise<ExportSink> {
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle("exports", { create: true });
  for await (const name of dir.keys()) await dir.removeEntry(name);
  const handle = await dir.getFileHandle(`export.${extension}`, { create: true });
  const writable = await handle.createWritable();
  return { writable, done: () => handle.getFile() };
}

self.onmessage = async (event: MessageEvent<ToWorker>) => {
  const message = event.data;
  if (message.type === "cancel") {
    controller?.abort();
    return;
  }
  controller = new AbortController();
  const { job } = message;
  try {
    const sink = job.settings.format === "gif" ? undefined : await opfsSink(job.settings.format);
    const result = await runExport(job, {
      sink,
      signal: controller.signal,
      onProgress: (progress) => {
        post({ type: "progress", progress });
      },
    });
    post({ type: "done", result });
  } catch (e) {
    const cancelled = e instanceof DOMException && e.name === "AbortError";
    const message =
      e instanceof ExportError
        ? e.message
        : cancelled
          ? "The export was cancelled."
          : `The export failed: ${e instanceof Error ? e.message : String(e)}`;
    post({ type: "error", message, cancelled });
  } finally {
    job.backgroundImage?.close();
    controller = null;
  }
};
