import { useLocalStorage } from "@vueuse/core";
import { defineStore } from "pinia";
import { computed, ref, shallowRef, watch } from "vue";
import { liveMic } from "./live-mic";
import type { TrackInfo } from "@/db/schema";
import {
  captureStreams,
  CaptureError,
  DEFAULT_CAPTURE,
  describeCaptureError,
  type Capture,
  type CaptureOptions,
} from "@/features/recorder/capture";
import { pickMimeType, screenBitrate } from "@/features/recorder/mime";
import {
  createMediaRecorder,
  RecordingSession,
  type SessionTrack,
} from "@/features/recorder/session";
import { mediaStore, projects } from "@/features/projects/services";

export type RecorderPhase = "setup" | "starting" | "countdown" | "recording" | "paused" | "saving";

const COUNTDOWN_SECONDS = 3;

/** The recording flow: options, capture, countdown, the session, and saving the project. */
export const useRecorderStore = defineStore("recorder", () => {
  const options = useLocalStorage<CaptureOptions>("framecraft:capture", DEFAULT_CAPTURE, {
    mergeDefaults: true,
  });
  const useCountdown = useLocalStorage("framecraft:countdown", true);

  const phase = ref<RecorderPhase>("setup");
  const error = ref<string | null>(null);
  const countdown = ref(0);
  const elapsedMs = ref(0);
  const capture = shallowRef<Capture | null>(null);
  const projectId = ref<string | null>(null);

  let session: RecordingSession | null = null;
  let ticker: number | undefined;
  let countdownTimer: number | undefined;
  /** Grabs a thumbnail from the live preview; set by the page that shows it. */
  let thumbnailSource: (() => Promise<Blob | null>) | null = null;

  const busy = computed(() => phase.value !== "setup");

  /** A microphone opened only to check its level before recording. */
  const micCheck = shallowRef<MediaStream | null>(null);
  /** The microphone the top-bar meter shows: the one being recorded, or the one being checked. */
  const micStream = computed(() => capture.value?.microphone ?? micCheck.value);
  watch(micStream, (s) => {
    liveMic.value = s;
  });

  async function startMicCheck(): Promise<void> {
    if (micCheck.value) return;
    error.value = null;
    try {
      const id = options.value.microphoneId;
      micCheck.value = await navigator.mediaDevices.getUserMedia({
        audio: id ? { deviceId: { exact: id } } : true,
      });
    } catch (e) {
      error.value = describeCaptureError(e, "microphone");
    }
  }

  function stopMicCheck(): void {
    micCheck.value?.getTracks().forEach((t) => {
      t.stop();
    });
    micCheck.value = null;
  }

  function setThumbnailSource(source: (() => Promise<Blob | null>) | null): void {
    thumbnailSource = source;
  }

  function release(): void {
    window.clearInterval(ticker);
    window.clearInterval(countdownTimer);
    capture.value?.release();
    capture.value = null;
    session = null;
  }

  /** Step 1: the user clicks "Choose what to share". Returns when the countdown has started. */
  async function prepare(): Promise<void> {
    if (phase.value !== "setup") return;
    error.value = null;
    stopMicCheck();
    phase.value = "starting";
    try {
      capture.value = await captureStreams(options.value);
    } catch (e) {
      error.value = e instanceof CaptureError ? e.message : "Recording could not start.";
      phase.value = "setup";
      return;
    }
    capture.value.displayTrack.addEventListener("ended", () => {
      // The browser's own "Stop sharing" button.
      if (phase.value === "countdown") cancel();
      else if (phase.value === "recording" || phase.value === "paused") void stop();
    });
    if (!useCountdown.value) {
      await begin();
      return;
    }
    phase.value = "countdown";
    countdown.value = COUNTDOWN_SECONDS;
    countdownTimer = window.setInterval(() => {
      countdown.value -= 1;
      if (countdown.value <= 0) {
        window.clearInterval(countdownTimer);
        void begin();
      }
    }, 1000);
  }

  /** Step 2: the countdown is over (or skipped). */
  async function begin(): Promise<void> {
    const c = capture.value;
    if (!c) return;
    window.clearInterval(countdownTimer);
    const isSupported = (t: string) => MediaRecorder.isTypeSupported(t);
    const screenType = pickMimeType(isSupported, c.hasAudio);
    const cameraType = pickMimeType(isSupported, false);
    if (!screenType || (c.camera && !cameraType)) {
      error.value = "This browser cannot record video in WebM or MP4.";
      release();
      phase.value = "setup";
      return;
    }
    const camSettings = c.camera?.getVideoTracks()[0]?.getSettings();
    const trackInfo: TrackInfo[] = [
      {
        kind: "screen",
        mimeType: screenType,
        width: c.width,
        height: c.height,
        offsetMs: 0,
        hasAudio: c.hasAudio,
        ...(c.ducking !== null ? { ducking: c.ducking } : {}),
      },
    ];
    const tracks: SessionTrack[] = [
      {
        kind: "screen",
        stream: c.screen,
        mimeType: screenType,
        videoBitsPerSecond: screenBitrate(c.width, c.height),
      },
    ];
    if (c.camera && cameraType) {
      trackInfo.push({
        kind: "camera",
        mimeType: cameraType,
        width: camSettings?.width ?? 1280,
        height: camSettings?.height ?? 720,
        offsetMs: 0,
        hasAudio: false,
      });
      tracks.push({
        kind: "camera",
        stream: c.camera,
        mimeType: cameraType,
        videoBitsPerSecond: 2_500_000,
      });
    }
    const project = await projects.create(trackInfo);
    projectId.value = project.id;
    session = new RecordingSession(project.id, tracks, {
      store: mediaStore,
      createRecorder: createMediaRecorder,
      now: () => performance.now(),
      onProgress: (ms) => {
        void projects.updateDuration(project.id, ms);
      },
      onError: (e) => {
        error.value = e.message;
        void stop();
      },
    });
    session.start();
    phase.value = "recording";
    elapsedMs.value = 0;
    ticker = window.setInterval(() => {
      elapsedMs.value = session?.elapsedMs() ?? 0;
    }, 100);
  }

  function cancel(): void {
    release();
    phase.value = "setup";
  }

  function pause(): void {
    session?.pause();
    if (session?.state === "paused") phase.value = "paused";
  }

  function resume(): void {
    session?.resume();
    if (session?.state === "recording") phase.value = "recording";
  }

  /** Stops, saves and returns the id of the saved project (null when nothing was recorded). */
  async function stop(): Promise<string | null> {
    if (!session || (phase.value !== "recording" && phase.value !== "paused")) return null;
    phase.value = "saving";
    const id = projectId.value;
    const current = session;
    const thumb = thumbnailSource ? await thumbnailSource().catch(() => null) : null;
    let duration = current.elapsedMs();
    try {
      duration = await current.stop();
    } catch (e) {
      error.value = e instanceof Error ? e.message : "The recording could not be saved completely.";
    }
    release();
    if (id) {
      await projects.finish(id, duration);
      if (thumb) await projects.setThumbnail(id, thumb);
    }
    elapsedMs.value = duration;
    phase.value = "setup";
    projectId.value = null;
    lastSaved.value = id;
    return id;
  }

  /** The project saved by the last stop, so the page can open it. */
  const lastSaved = ref<string | null>(null);

  return {
    options,
    useCountdown,
    phase,
    busy,
    error,
    countdown,
    elapsedMs,
    capture,
    projectId,
    lastSaved,
    micCheck,
    micStream,
    startMicCheck,
    stopMicCheck,
    prepare,
    begin,
    cancel,
    pause,
    resume,
    stop,
    setThumbnailSource,
  };
});
