import { computed, ref, shallowRef, type Ref } from "vue";
import type { Project } from "@/db/schema";

/**
 * The editor's clock: the hidden screen video drives it, the preview draws from it, the timeline shows and moves
 * it. One instance per open project, shared by the preview and the timeline.
 */
export function usePlayback(project: Ref<Project | undefined>) {
  const screen = shallowRef<HTMLVideoElement | null>(null);
  const playing = ref(false);
  const time = ref(0);
  const duration = computed(() => (project.value?.durationMs ?? 0) / 1000);
  /** Called after a seek so the camera follows (set by the preview). */
  let onSeek: (() => void) | null = null;

  /** The preview hands over its hidden screen video (null when it unmounts). */
  function attach(video: HTMLVideoElement | null): void {
    screen.value = video;
  }

  function setSeekListener(listener: (() => void) | null): void {
    onSeek = listener;
  }

  async function toggle(): Promise<void> {
    const s = screen.value;
    if (!s) return;
    if (s.paused) {
      if (time.value >= duration.value - 0.05) s.currentTime = 0;
      await s.play();
    } else {
      s.pause();
    }
  }

  function seek(seconds: number): void {
    const s = screen.value;
    if (!s) return;
    const t = Math.min(Math.max(0, seconds), duration.value || s.duration || 0);
    s.currentTime = t;
    time.value = t;
    onSeek?.();
  }

  /** Moves by `delta` seconds (the transport's back and forward buttons, the arrow keys). */
  function step(delta: number): void {
    seek(time.value + delta);
  }

  return { screen, attach, playing, time, duration, toggle, seek, step, setSeekListener };
}

export type Playback = ReturnType<typeof usePlayback>;
