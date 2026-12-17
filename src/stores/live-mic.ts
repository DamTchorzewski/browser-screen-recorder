import { computed, shallowRef } from "vue";

/**
 * The microphone the top-bar meter shows: the one being recorded, or one opened only to check its level.
 * Kept apart from the recorder store so the app shell does not load the whole recorder.
 */
export const recordingMic = shallowRef<MediaStream | null>(null);
/** A microphone opened only to check its level before recording. */
export const checkMic = shallowRef<MediaStream | null>(null);
export const liveMic = computed(() => recordingMic.value ?? checkMic.value);
/** True while a recording runs: the top bar shows it in its status pill. */
export const recordingNow = shallowRef(false);

/** Opens the microphone (the chosen one, or the default) to show its level. Throws what getUserMedia throws. */
export async function startMicCheck(deviceId?: string): Promise<void> {
  if (checkMic.value) return;
  checkMic.value = await navigator.mediaDevices.getUserMedia({
    audio: deviceId ? { deviceId: { exact: deviceId } } : true,
  });
}

export function stopMicCheck(): void {
  checkMic.value?.getTracks().forEach((t) => {
    t.stop();
  });
  checkMic.value = null;
}
