import { onScopeDispose, ref, watch, type Ref } from "vue";
import { ballistics, meterLevel } from "@/engine/audio/level";

/** Bars of the meter in the top bar: the last few readings, newest on the right. */
export const METER_BARS = 18;

/**
 * The live level of a microphone stream for the meter: a reading every frame (0..1) and the recent history the
 * bars draw. Nothing runs while there is no stream. Uses its own AudioContext, so it never touches the mix that
 * is being recorded.
 */
export function useMicLevel(stream: Ref<MediaStream | null>) {
  const level = ref(0);
  const history = ref<number[]>(Array.from({ length: METER_BARS }, () => 0));
  let context: AudioContext | null = null;
  let frame = 0;
  let lastPush = 0;

  function stop(): void {
    cancelAnimationFrame(frame);
    void context?.close();
    context = null;
    level.value = 0;
    history.value = history.value.map(() => 0);
  }

  watch(
    stream,
    (s) => {
      stop();
      if (!s || s.getAudioTracks().length === 0) return;
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(s).connect(analyser);
      const buffer = new Float32Array(analyser.fftSize);
      let last = performance.now();
      const tick = (now: number) => {
        analyser.getFloatTimeDomainData(buffer);
        level.value = ballistics(level.value, meterLevel(buffer), (now - last) / 1000);
        last = now;
        if (now - lastPush > 60) {
          lastPush = now;
          history.value = [...history.value.slice(1), level.value];
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    },
    { immediate: true },
  );
  onScopeDispose(stop);

  return { level, history };
}
