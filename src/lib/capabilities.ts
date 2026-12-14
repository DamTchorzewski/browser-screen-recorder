/** One browser feature FrameCraft relies on, and what is lost without it. */
export interface Capability {
  id: "display-capture" | "media-recorder" | "opfs" | "webcodecs" | "webgl2" | "indexeddb";
  label: string;
  /** What the user cannot do when the feature is missing. */
  without: string;
  required: boolean;
  available: boolean;
}

/** The parts of `window` the probe reads; a plain object in tests. */
export interface CapabilityEnv {
  navigator?: {
    mediaDevices?: { getDisplayMedia?: unknown };
    storage?: { getDirectory?: unknown };
  };
  MediaRecorder?: unknown;
  VideoEncoder?: unknown;
  VideoDecoder?: unknown;
  indexedDB?: unknown;
  /** Returns true when a WebGL2 context can be created. */
  hasWebGL2?: () => boolean;
}

/** Probes the features without asking for any permission. */
export function probeCapabilities(env: CapabilityEnv): Capability[] {
  const nav = env.navigator;
  return [
    {
      id: "display-capture",
      label: "Screen capture",
      without: "Recording a screen, window or tab is not possible in this browser.",
      required: true,
      available: typeof nav?.mediaDevices?.getDisplayMedia === "function",
    },
    {
      id: "media-recorder",
      label: "Media recorder",
      without: "The recording cannot be written while it runs.",
      required: true,
      available: typeof env.MediaRecorder === "function",
    },
    {
      id: "opfs",
      label: "Private file storage",
      without: "Recordings cannot be kept on this device between visits.",
      required: true,
      available: typeof nav?.storage?.getDirectory === "function",
    },
    {
      id: "indexeddb",
      label: "Project database",
      without: "Projects cannot be listed or reopened.",
      required: true,
      available: env.indexedDB !== undefined && env.indexedDB !== null,
    },
    {
      id: "webcodecs",
      label: "Hardware video encoding",
      without: "Export falls back to a slower software encoder.",
      required: false,
      available: typeof env.VideoEncoder === "function" && typeof env.VideoDecoder === "function",
    },
    {
      id: "webgl2",
      label: "GPU rendering",
      without: "The studio preview and export cannot draw backgrounds, zoom or blur.",
      required: true,
      available: env.hasWebGL2?.() ?? false,
    },
  ];
}

/** True when every required feature is there. */
export function canRecord(capabilities: Capability[]): boolean {
  return capabilities.every((c) => !c.required || c.available);
}

/** The real browser environment. */
export function browserEnv(): CapabilityEnv {
  return {
    navigator,
    MediaRecorder: globalThis.MediaRecorder,
    VideoEncoder: (globalThis as { VideoEncoder?: unknown }).VideoEncoder,
    VideoDecoder: (globalThis as { VideoDecoder?: unknown }).VideoDecoder,
    indexedDB: globalThis.indexedDB,
    hasWebGL2: () => {
      try {
        return document.createElement("canvas").getContext("webgl2") !== null;
      } catch {
        return false;
      }
    },
  };
}
