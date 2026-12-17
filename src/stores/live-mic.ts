import { shallowRef } from "vue";

/**
 * The microphone the top-bar meter shows, if any: set by the recorder (a level check, or the recording).
 * Kept apart from the recorder store so the app shell does not load the whole recorder.
 */
export const liveMic = shallowRef<MediaStream | null>(null);
