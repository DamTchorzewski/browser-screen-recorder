import { computed, onScopeDispose, ref, type Ref } from "vue";
import type { Project } from "@/db/schema";
import { sensitiveBoxes, type DetectedText } from "@/engine/analysis/sensitive";
import {
  addBlur,
  blurBoxAt,
  setBlurTrack,
  type BlurBox,
  type BlurKey,
} from "@/engine/timeline/blur";
import { mediaStore } from "@/features/projects/services";
import type { FromAnalysis, ToAnalysis } from "./analysis.worker";
import type { Playback } from "./usePlayback";
import type { ProjectEdit } from "./useProjectEdit";

/** The Shape Detection API's text detector, where the browser has it (Chromium behind a flag). */
interface TextDetectorLike {
  detect(source: ImageBitmapSource): Promise<DetectedText[]>;
}
type TextDetectorCtor = new () => TextDetectorLike;

function textDetector(): TextDetectorCtor | null {
  const ctor = (globalThis as { TextDetector?: TextDetectorCtor }).TextDetector;
  return typeof ctor === "function" ? ctor : null;
}

/**
 * Smart Blur in the editor: following a region's content through the recording (in the analysis worker), and
 * "Hide text", which finds e-mail addresses, phone numbers and keys in the frame on screen and blurs each.
 * Every change is one undo step.
 */
export function useSmartBlur(
  project: Ref<Project | undefined>,
  history: ProjectEdit,
  playback: Playback,
) {
  const running = ref(false);
  const progress = ref(0);
  const message = ref<string | null>(null);
  const canHideText = textDetector() !== null;
  let worker: Worker | null = null;

  function stop(): void {
    worker?.terminate();
    worker = null;
  }
  onScopeDispose(stop);

  async function trackKeys(p: Project, from: number, to: number, at: number, box: BlurBox) {
    const info = p.tracks.find((t) => t.kind === "screen");
    const screen = info ? await mediaStore.readTrack(p.id, "screen", info.mimeType) : null;
    if (!screen) throw new Error("The recording file is missing from this browser's storage.");
    return new Promise<BlurKey[]>((resolve, reject) => {
      const w = new Worker(new URL("./analysis.worker.ts", import.meta.url), { type: "module" });
      worker = w;
      w.onmessage = (event: MessageEvent<FromAnalysis>) => {
        const m = event.data;
        if (m.type === "progress") progress.value = m.done / m.total;
        else if (m.type === "blur-done") resolve(m.keys);
        else if (m.type === "error") reject(new Error(m.message));
      };
      w.onerror = (event) => {
        reject(new Error(event.message || "Tracking stopped."));
      };
      w.postMessage({
        type: "track-blur",
        screen,
        request: { from, to, at, box },
      } satisfies ToAnalysis);
    });
  }

  /** Follows the content under a region through its whole time. */
  async function track(id: string): Promise<void> {
    const p = project.value;
    const blur = history.edit.value?.blurs.find((b) => b.id === id);
    if (!p || !blur || running.value) return;
    running.value = true;
    progress.value = 0;
    message.value = "Following the region";
    try {
      // A still box is followed from the moment it was placed; a tracked one from the playhead, where the
      // user may just have corrected it.
      const placed = blur.tracked ? playback.time.value : (blur.keys[0]?.t ?? blur.start);
      const at = Math.min(blur.end, Math.max(blur.start, placed));
      const keys = await trackKeys(p, blur.start, blur.end, at, blurBoxAt(blur, at));
      stop();
      const edit = history.edit.value;
      if (!edit || keys.length === 0) {
        message.value = "The region could not be followed.";
        return;
      }
      history.apply(setBlurTrack(edit, id, keys));
      message.value = `The region follows its content for ${keys.length} frames.`;
    } catch (e) {
      message.value = e instanceof Error ? e.message : "Tracking stopped.";
    } finally {
      stop();
      running.value = false;
    }
  }

  /** Blurs the private text in the frame at the playhead; returns the ids of the new regions. */
  async function hideText(source: HTMLVideoElement | null): Promise<string[]> {
    const Detector = textDetector();
    const edit = history.edit.value;
    if (!Detector || !source || !edit || running.value) return [];
    running.value = true;
    message.value = "Reading the text on screen";
    try {
      const found = await new Detector().detect(source);
      const boxes = sensitiveBoxes(found, { width: source.videoWidth, height: source.videoHeight });
      if (boxes.length === 0) {
        message.value = "No e-mail address, phone number or key was found in this frame.";
        return [];
      }
      let next = edit;
      const ids: string[] = [];
      for (const b of boxes) {
        const added = addBlur(next, playback.time.value, playback.duration.value, b.box);
        next = added.edit;
        ids.push(added.id);
      }
      history.apply(next);
      message.value = `Blurred ${boxes.length} ${boxes.length === 1 ? "line" : "lines"} of private text. Press Follow on each to track it.`;
      return ids;
    } catch (e) {
      message.value = e instanceof Error ? e.message : "The text could not be read.";
      return [];
    } finally {
      running.value = false;
    }
  }

  const label = computed(() =>
    running.value ? `Following ${Math.round(progress.value * 100)} %` : "Follow content",
  );

  return { track, hideText, canHideText, running, progress, message, label };
}

export type SmartBlur = ReturnType<typeof useSmartBlur>;
