import { computed, onScopeDispose, ref, type Ref } from "vue";
import type { Project } from "@/db/schema";
import { suggestZooms, withSuggestedZooms } from "@/engine/analysis/suggest";
import type { CursorTrack } from "@/engine/analysis/track";
import { computeLayout, outputSize } from "@/engine/compositor/layout";
import type { ProjectStyle } from "@/engine/compositor/style";
import { mediaStore, projects } from "@/features/projects/services";
import type { FromAnalysis, ToAnalysis } from "./analysis.worker";
import type { ProjectEdit } from "./useProjectEdit";

/**
 * Auto-zoom: finds the cursor in the recording (once; the result is saved with the project), then adds a zoom
 * where it clicks. The zooms are ordinary ones, added as one undo step.
 */
export function useAutoZoom(
  project: Ref<Project | undefined>,
  style: Ref<ProjectStyle | null>,
  history: ProjectEdit,
) {
  const running = ref(false);
  const progress = ref(0);
  /** What the last run did, for a polite live region. */
  const message = ref<string | null>(null);
  let worker: Worker | null = null;

  function stop(): void {
    worker?.terminate();
    worker = null;
  }
  onScopeDispose(stop);

  async function findCursor(p: Project): Promise<CursorTrack | null> {
    const info = p.tracks.find((t) => t.kind === "screen");
    const screen = info ? await mediaStore.readTrack(p.id, "screen", info.mimeType) : null;
    if (!screen) throw new Error("The recording file is missing from this browser's storage.");
    return new Promise((resolve, reject) => {
      const w = new Worker(new URL("./analysis.worker.ts", import.meta.url), { type: "module" });
      worker = w;
      w.onmessage = (event: MessageEvent<FromAnalysis>) => {
        const m = event.data;
        if (m.type === "progress") progress.value = m.done / m.total;
        else if (m.type === "done") resolve(m.track);
        else if (m.type === "error") reject(new Error(m.message));
      };
      w.onerror = (event) => {
        reject(new Error(event.message || "The analysis stopped."));
      };
      w.postMessage({ type: "start", screen, duration: p.durationMs / 1000 } satisfies ToAnalysis);
    });
  }

  async function run(): Promise<void> {
    const p = project.value;
    const s = style.value;
    const edit = history.edit.value;
    if (!p || !s || !edit || running.value) return;
    running.value = true;
    progress.value = 0;
    message.value = "Finding the cursor";
    try {
      let track = p.cursor ?? null;
      if (!track) {
        track = await findCursor(p);
        if (track) await projects.setCursor(p.id, track);
      }
      if (!track) {
        message.value = "No cursor was found in this recording. Add zooms by hand with Add zoom.";
        return;
      }
      const suggestions = suggestZooms(track, p.durationMs / 1000);
      // The zoom focus is a point of the output frame: map the recording's point into the window.
      const info = p.tracks.find((t) => t.kind === "screen");
      const source = { width: info?.width ?? 1920, height: info?.height ?? 1080 };
      const out = outputSize(s.aspect, source);
      const win = computeLayout(s, source, out, null).window;
      const next = withSuggestedZooms(edit, suggestions, (x, y) => ({
        x: (win.x + x * win.width) / out.width,
        y: (win.y + y * win.height) / out.height,
      }));
      const added = next.zooms.length - edit.zooms.length;
      history.apply(next);
      const clicks = track.clicks.length;
      message.value =
        added > 0
          ? `Added ${added} ${added === 1 ? "zoom" : "zooms"} from ${clicks} ${clicks === 1 ? "click" : "clicks"}.`
          : clicks
            ? "The clicks are already covered by zooms."
            : "The cursor was found, but no clicks: add zooms by hand with Add zoom.";
    } catch (e) {
      message.value = e instanceof Error ? e.message : "Auto-zoom stopped.";
    } finally {
      stop();
      running.value = false;
    }
  }

  const label = computed(() =>
    running.value ? `Finding the cursor ${Math.round(progress.value * 100)} %` : "Auto-zoom",
  );

  return { run, running, progress, message, label };
}

export type AutoZoom = ReturnType<typeof useAutoZoom>;
