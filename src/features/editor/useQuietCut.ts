import { computed, onScopeDispose, ref, type Ref } from "vue";
import type { Project } from "@/db/schema";
import { findQuietSpans, withQuietCut } from "@/engine/analysis/quiet";
import { mediaStore } from "@/features/projects/services";
import type { FromAnalysis, ToAnalysis } from "./analysis.worker";
import type { ProjectEdit } from "./useProjectEdit";

/**
 * Cut quiet parts: measures where nothing moves and nothing is heard (in the analysis worker), then cuts those
 * stretches out of the edit as one undo step. The cuts stay visible, hatched, on the timeline.
 */
export function useQuietCut(project: Ref<Project | undefined>, history: ProjectEdit) {
  const running = ref(false);
  const progress = ref(0);
  const message = ref<string | null>(null);
  let worker: Worker | null = null;

  function stop(): void {
    worker?.terminate();
    worker = null;
  }
  onScopeDispose(stop);

  async function measure(p: Project): Promise<{ motion: number[]; sound: number[] | null }> {
    const info = p.tracks.find((t) => t.kind === "screen");
    const screen = info ? await mediaStore.readTrack(p.id, "screen", info.mimeType) : null;
    if (!screen) throw new Error("The recording file is missing from this browser's storage.");
    return new Promise((resolve, reject) => {
      const w = new Worker(new URL("./analysis.worker.ts", import.meta.url), { type: "module" });
      worker = w;
      w.onmessage = (event: MessageEvent<FromAnalysis>) => {
        const m = event.data;
        if (m.type === "progress") progress.value = m.done / m.total;
        else if (m.type === "activity-done") resolve({ motion: m.motion, sound: m.sound });
        else if (m.type === "error") reject(new Error(m.message));
      };
      w.onerror = (event) => {
        reject(new Error(event.message || "The analysis stopped."));
      };
      w.postMessage({
        type: "activity",
        screen,
        duration: p.durationMs / 1000,
      } satisfies ToAnalysis);
    });
  }

  async function run(): Promise<void> {
    const p = project.value;
    const edit = history.edit.value;
    if (!p || !edit || running.value) return;
    running.value = true;
    progress.value = 0;
    message.value = "Looking for quiet parts";
    try {
      const duration = p.durationMs / 1000;
      const { motion, sound } = await measure(p);
      const spans = findQuietSpans(motion, sound, duration);
      const result = withQuietCut(edit, spans);
      if (result.cuts > 0) history.apply(result.edit);
      message.value =
        result.cuts > 0
          ? `Cut ${result.cuts} quiet ${result.cuts === 1 ? "part" : "parts"}, ${result.removed.toFixed(1)} s shorter. Undo brings them back.`
          : spans.length
            ? "The quiet parts are already cut."
            : "No quiet part of two seconds or more was found.";
    } catch (e) {
      message.value = e instanceof Error ? e.message : "Cut quiet parts stopped.";
    } finally {
      stop();
      running.value = false;
    }
  }

  const label = computed(() =>
    running.value ? `Listening ${Math.round(progress.value * 100)} %` : "Cut quiet parts",
  );

  return { run, running, progress, message, label };
}

export type QuietCut = ReturnType<typeof useQuietCut>;
