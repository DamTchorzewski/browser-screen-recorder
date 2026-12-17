import duckingWorklet from "./ducking.worklet.ts?worker&url";

/** What the user chose to record besides the screen. */
export interface CaptureOptions {
  camera: boolean;
  cameraId: string | null;
  microphone: boolean;
  microphoneId: string | null;
  /** Ask for the tab or system audio along with the screen (Chromium shows a checkbox in the picker). */
  systemAudio: boolean;
  /** Lower the screen sound while the microphone hears you (engine/audio/ducking.ts). */
  ducking: boolean;
  /** Gain of the screen sound while you speak (DUCKING_LEVELS). */
  duckingAmount: number;
}

export const DEFAULT_CAPTURE: CaptureOptions = {
  camera: false,
  cameraId: null,
  microphone: true,
  microphoneId: null,
  systemAudio: true,
  ducking: true,
  duckingAmount: 0.25,
};

/** The streams of one recording, ready for the recorders. */
export interface Capture {
  /** The screen video plus the mixed audio (system + microphone), if any. */
  screen: MediaStream;
  camera: MediaStream | null;
  /** The microphone on its own, for the level meter. */
  microphone: MediaStream | null;
  /** The gain the screen sound was ducked to while you spoke, or null when it was not ducked. */
  ducking: number | null;
  /** The raw display track, to notice the browser's own "Stop sharing" button. */
  displayTrack: MediaStreamTrack;
  width: number;
  height: number;
  hasAudio: boolean;
  release(): void;
}

/** Turns a getDisplayMedia / getUserMedia failure into a sentence for the user. */
export function describeCaptureError(
  error: unknown,
  what: "screen" | "camera" | "microphone",
): string {
  const name = (error as { name?: unknown } | null)?.name;
  switch (name) {
    case "NotAllowedError":
      return what === "screen"
        ? "Sharing was cancelled, or the browser is not allowed to capture the screen."
        : `The browser is not allowed to use the ${what}. Allow it in the address bar, then try again.`;
    case "NotFoundError":
      return `No ${what} was found. Connect one, or switch it off.`;
    case "NotReadableError":
      return `The ${what} is busy in another app. Close that app, or switch the ${what} off.`;
    case "OverconstrainedError":
      return `The chosen ${what} is no longer available. Pick another one.`;
    default:
      return `The ${what} could not be started.`;
  }
}

export class CaptureError extends Error {
  constructor(
    message: string,
    readonly source: "screen" | "camera" | "microphone",
  ) {
    super(message);
    this.name = "CaptureError";
  }
}

function stopAll(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((t) => {
    t.stop();
  });
}

/**
 * Asks for the screen first (it must run while the click still counts as a user gesture), then the camera and
 * the microphone. The system audio and the microphone are mixed into one track with Web Audio.
 */
export async function captureStreams(options: CaptureOptions): Promise<Capture> {
  const md = navigator.mediaDevices;
  let display: MediaStream;
  try {
    display = await md.getDisplayMedia({
      video: { frameRate: { ideal: 60, max: 60 }, cursor: "always" } as MediaTrackConstraints,
      audio: options.systemAudio,
      // Chromium hints: offer the whole screen first, hide this tab, let the user switch surfaces.
      selfBrowserSurface: "exclude",
      surfaceSwitching: "include",
      systemAudio: options.systemAudio ? "include" : "exclude",
    } as DisplayMediaStreamOptions);
  } catch (error) {
    throw new CaptureError(describeCaptureError(error, "screen"), "screen");
  }

  let camera: MediaStream | null = null;
  let mic: MediaStream | null = null;
  try {
    if (options.camera) {
      try {
        camera = await md.getUserMedia({
          video: {
            ...(options.cameraId ? { deviceId: { exact: options.cameraId } } : {}),
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
      } catch (error) {
        throw new CaptureError(describeCaptureError(error, "camera"), "camera");
      }
    }
    if (options.microphone) {
      try {
        mic = await md.getUserMedia({
          audio: {
            ...(options.microphoneId ? { deviceId: { exact: options.microphoneId } } : {}),
            echoCancellation: true,
            noiseSuppression: true,
          },
        });
      } catch (error) {
        throw new CaptureError(describeCaptureError(error, "microphone"), "microphone");
      }
    }
  } catch (error) {
    stopAll(display);
    stopAll(camera);
    throw error;
  }

  const [displayTrack] = display.getVideoTracks();
  if (!displayTrack) {
    stopAll(display);
    stopAll(camera);
    stopAll(mic);
    throw new CaptureError("The shared screen has no picture.", "screen");
  }
  const screenSound = display.getAudioTracks();
  const micSound = mic?.getAudioTracks() ?? [];
  const audioSources = [...screenSound, ...micSound];
  let audioContext: AudioContext | null = null;
  let audioTrack: MediaStreamTrack | undefined = audioSources[0];
  let ducking: number | null = null;
  if (audioSources.length > 1) {
    const context = new AudioContext();
    audioContext = context;
    const destination = context.createMediaStreamDestination();
    const source = (tracks: MediaStreamTrack[]) =>
      context.createMediaStreamSource(new MediaStream(tracks));
    let ducker: AudioWorkletNode | null = null;
    if (options.ducking && screenSound.length && micSound.length) {
      try {
        await context.audioWorklet.addModule(duckingWorklet);
        ducker = new AudioWorkletNode(context, "framecraft-ducker", {
          numberOfInputs: 2,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          processorOptions: { amount: options.duckingAmount },
        });
      } catch {
        // No audio worklets (an old browser): record the plain mix rather than fail.
        ducker = null;
      }
    }
    if (ducker) {
      source(screenSound).connect(ducker, 0, 0);
      source(micSound).connect(ducker, 0, 1);
      ducker.connect(destination);
      ducking = options.duckingAmount;
    } else {
      for (const track of audioSources) source([track]).connect(destination);
    }
    audioTrack = destination.stream.getAudioTracks()[0];
  }
  const screen = new MediaStream(audioTrack ? [displayTrack, audioTrack] : [displayTrack]);
  const settings = displayTrack.getSettings();

  return {
    screen,
    camera,
    microphone: mic,
    ducking,
    displayTrack,
    width: settings.width ?? 1920,
    height: settings.height ?? 1080,
    hasAudio: audioTrack !== undefined,
    release: () => {
      stopAll(display);
      stopAll(camera);
      stopAll(mic);
      stopAll(screen);
      void audioContext?.close();
    },
  };
}

/** The cameras and microphones; names are empty until the user has allowed one of them once. */
export async function listDevices(): Promise<{
  cameras: MediaDeviceInfo[];
  microphones: MediaDeviceInfo[];
}> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return {
    cameras: devices.filter((d) => d.kind === "videoinput" && d.deviceId),
    microphones: devices.filter((d) => d.kind === "audioinput" && d.deviceId),
  };
}
