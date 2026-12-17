import { computed, ref, shallowRef, type Ref } from "vue";
import type { Project } from "@/db/schema";
import {
  firstSegment,
  lastSegment,
  playableFrom,
  sourceToOutput,
  type Edit,
} from "@/engine/timeline/edit";

/**
 * The editor's clock: the hidden screen video drives it, the preview draws from it, the timeline shows and moves
 * it. One instance per open project, shared by the preview and the timeline. Times are in seconds of the
 * recording; while playing, the clock jumps over cut parts and runs each segment at its speed.
 */
export function usePlayback(project: Ref<Project | undefined>, edit: Ref<Edit | null>) {
  const screen = shallowRef<HTMLVideoElement | null>(null);
  const playing = ref(false);
  const time = ref(0);
  /** Preview speed on top of each segment's own (the speed chip); the export ignores it. */
  const rate = ref(1);
  const duration = computed(() => (project.value?.durationMs ?? 0) / 1000);
  /** Where the playhead is in the edited video, or null inside a cut. */
  const outputTime = computed(() =>
    edit.value ? sourceToOutput(edit.value, time.value) : time.value,
  );
  /** Called after a seek so the camera follows (set by the preview). */
  let onSeek: (() => void) | null = null;

  /** The preview hands over its hidden screen video (null when it unmounts). */
  function attach(video: HTMLVideoElement | null): void {
    screen.value = video;
    // The export resamples sound (the pitch follows the speed); the preview sounds the same.
    if (video) video.preservesPitch = false;
  }

  function setSeekListener(listener: (() => void) | null): void {
    onSeek = listener;
  }

  /**
   * Keeps a playing video inside the cut: called on every frame. Jumps over a cut part, sets the speed of
   * the segment, and stops after the last segment.
   */
  function follow(): void {
    const s = screen.value;
    if (!s || !edit.value) return;
    const at = playableFrom(edit.value, s.currentTime);
    if (!at) {
      s.pause();
      const end = lastSegment(edit.value).end;
      if (Math.abs(s.currentTime - end) > 0.05) s.currentTime = end;
      time.value = end;
      return;
    }
    const speed = at.segment.speed * rate.value;
    if (s.playbackRate !== speed) s.playbackRate = speed;
    if (at.source !== s.currentTime) {
      s.currentTime = at.source;
      onSeek?.();
    }
    time.value = Math.min(at.source, duration.value || at.source);
  }

  async function toggle(): Promise<void> {
    const s = screen.value;
    if (!s) return;
    if (s.paused) {
      const at = edit.value ? playableFrom(edit.value, time.value) : null;
      if (edit.value && !at) seek(firstSegment(edit.value).start);
      else if (!edit.value && time.value >= duration.value - 0.05) seek(0);
      follow();
      await s.play();
    } else {
      s.pause();
    }
  }

  function setRate(value: number): void {
    rate.value = value;
    follow();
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

  return {
    screen,
    attach,
    playing,
    time,
    rate,
    setRate,
    outputTime,
    duration,
    edit,
    toggle,
    seek,
    step,
    follow,
    setSeekListener,
  };
}

export type Playback = ReturnType<typeof usePlayback>;
