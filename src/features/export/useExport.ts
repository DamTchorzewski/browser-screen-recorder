import { onScopeDispose, ref, shallowRef } from "vue";
import type { Project } from "@/db/schema";
import type { ExportProgress, ExportResult } from "@/engine/codec/export-job";
import { exportFileName, type ExportSettings } from "@/engine/codec/settings";
import type { ProjectStyle } from "@/engine/compositor/style";
import type { CursorTrack } from "@/engine/analysis/track";
import type { Edit } from "@/engine/timeline/edit";
import { mediaStore, projects } from "@/features/projects/services";
import type { FromWorker, ToWorker } from "./protocol";

export type ExportState = "idle" | "running" | "done" | "error";

/** Saves a file through the browser's download, under a given name. */
export function download(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  // The browser has read the URL once the click is handled; a minute is generous.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}

/** Runs exports of one project in a worker and reports progress, the result or the error. */
export function useExport() {
  const state = ref<ExportState>("idle");
  const progress = ref<ExportProgress>({ frame: 0, frames: 0 });
  const result = shallowRef<(ExportResult & { name: string }) | null>(null);
  const error = ref<string | null>(null);
  const startedAt = ref(0);
  let worker: Worker | null = null;

  function stopWorker(): void {
    worker?.terminate();
    worker = null;
  }

  async function start(
    project: Project,
    style: ProjectStyle,
    edit: Edit,
    settings: ExportSettings,
  ): Promise<void> {
    if (state.value === "running") return;
    state.value = "running";
    error.value = null;
    result.value = null;
    progress.value = { frame: 0, frames: 0 };
    startedAt.value = performance.now();

    try {
      const screenInfo = project.tracks.find((t) => t.kind === "screen");
      const screen = screenInfo
        ? await mediaStore.readTrack(project.id, "screen", screenInfo.mimeType)
        : null;
      if (!screen) throw new Error("The recording file is missing from this browser's storage.");
      const cameraInfo = project.tracks.find((t) => t.kind === "camera");
      const cameraBlob =
        cameraInfo && style.camera.visible
          ? await mediaStore.readTrack(project.id, "camera", cameraInfo.mimeType)
          : null;
      let backgroundImage: ImageBitmap | null = null;
      if (style.background.kind === "image") {
        const asset = await projects.getAsset(style.background.assetId);
        if (asset) backgroundImage = await createImageBitmap(asset.blob);
      }

      stopWorker();
      const w = new Worker(new URL("./export.worker.ts", import.meta.url), { type: "module" });
      worker = w;
      const name = exportFileName(project.name, settings.format);
      w.onmessage = (event: MessageEvent<FromWorker>) => {
        const message = event.data;
        if (message.type === "progress") {
          progress.value = message.progress;
        } else if (message.type === "done") {
          result.value = { ...message.result, name };
          state.value = "done";
          stopWorker();
          download(message.result.file, name);
        } else {
          error.value = message.cancelled ? null : message.message;
          state.value = message.cancelled ? "idle" : "error";
          stopWorker();
        }
      };
      w.onerror = (event) => {
        error.value = `The export stopped: ${event.message || "the worker failed to start"}.`;
        state.value = "error";
        stopWorker();
      };
      const message: ToWorker = {
        type: "start",
        job: {
          // Vue proxies (nested ones too) cannot be cloned into a worker: send plain JSON copies.
          settings: JSON.parse(JSON.stringify(settings)) as ExportSettings,
          style: JSON.parse(JSON.stringify(style)) as ProjectStyle,
          edit: JSON.parse(JSON.stringify(edit)) as Edit,
          cursor: project.cursor
            ? (JSON.parse(JSON.stringify(project.cursor)) as CursorTrack)
            : null,
          screen,
          camera:
            cameraBlob && cameraInfo
              ? { blob: cameraBlob, offsetSeconds: cameraInfo.offsetMs / 1000 }
              : null,
          backgroundImage,
        },
      };
      w.postMessage(message, backgroundImage ? [backgroundImage] : []);
    } catch (e) {
      error.value = e instanceof Error ? e.message : "The export could not start.";
      state.value = "error";
    }
  }

  function cancel(): void {
    if (state.value !== "running") return;
    const message: ToWorker = { type: "cancel" };
    worker?.postMessage(message);
  }

  /** Back to the settings (after a finished or failed export). */
  function reset(): void {
    if (state.value === "running") return;
    state.value = "idle";
    error.value = null;
  }

  onScopeDispose(stopWorker);

  return { state, progress, result, error, startedAt, start, cancel, reset };
}
