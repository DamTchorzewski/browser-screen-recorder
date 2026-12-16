import type { MediaStore, TrackKind } from "@/engine/storage/media-store";

/** The part of MediaRecorder the session uses; a fake in unit tests. */
export interface RecorderLike {
  readonly state: "inactive" | "recording" | "paused";
  ondataavailable: ((event: { data: Blob }) => void) | null;
  onstop: (() => void) | null;
  onerror: ((event: Event) => void) | null;
  start(timeslice?: number): void;
  pause(): void;
  resume(): void;
  stop(): void;
}

export type RecorderFactory = (
  stream: MediaStream,
  options: { mimeType: string; videoBitsPerSecond?: number },
) => RecorderLike;

export interface SessionTrack {
  kind: TrackKind;
  stream: MediaStream;
  mimeType: string;
  videoBitsPerSecond?: number;
}

export interface SessionDeps {
  store: MediaStore;
  createRecorder: RecorderFactory;
  /** Monotonic milliseconds (performance.now). */
  now: () => number;
  /** Called after each chunk of the screen track is stored, with the duration so far. */
  onProgress?: (durationMs: number) => void;
  onError?: (error: Error) => void;
}

/** One chunk every second: a crash loses at most this much. */
export const TIMESLICE_MS = 1000;

export type SessionState = "idle" | "recording" | "paused" | "stopped";

/**
 * Records one or more streams (the screen, the camera) at once into the media store, chunk by chunk, and
 * measures the duration without the pauses. Framework-free so it can be unit-tested with fake recorders.
 */
export class RecordingSession {
  private recorders = new Map<TrackKind, RecorderLike>();
  private writes = new Map<TrackKind, Promise<void>>();
  private indexes = new Map<TrackKind, number>();
  private startedAt = 0;
  private pausedAt = 0;
  private pausedTotal = 0;
  private _state: SessionState = "idle";
  private failed: Error | null = null;

  constructor(
    private readonly projectId: string,
    private readonly tracks: SessionTrack[],
    private readonly deps: SessionDeps,
  ) {}

  get state(): SessionState {
    return this._state;
  }

  /** Recorded time without pauses. */
  elapsedMs(): number {
    if (this._state === "idle") return 0;
    const end =
      this._state === "paused" || this._state === "stopped" ? this.pausedAt : this.deps.now();
    return Math.max(0, end - this.startedAt - this.pausedTotal);
  }

  start(): void {
    if (this._state !== "idle") throw new Error(`cannot start a ${this._state} session`);
    for (const track of this.tracks) {
      const recorder = this.deps.createRecorder(track.stream, {
        mimeType: track.mimeType,
        ...(track.videoBitsPerSecond ? { videoBitsPerSecond: track.videoBitsPerSecond } : {}),
      });
      this.indexes.set(track.kind, 0);
      this.writes.set(track.kind, Promise.resolve());
      recorder.ondataavailable = (event) => {
        this.store(track.kind, event.data);
      };
      recorder.onerror = () => {
        this.fail(new Error(`The ${track.kind} recorder stopped with an error.`));
      };
      this.recorders.set(track.kind, recorder);
    }
    this.startedAt = this.deps.now();
    for (const recorder of this.recorders.values()) recorder.start(TIMESLICE_MS);
    this._state = "recording";
  }

  pause(): void {
    if (this._state !== "recording") return;
    for (const recorder of this.recorders.values()) recorder.pause();
    this.pausedAt = this.deps.now();
    this._state = "paused";
  }

  resume(): void {
    if (this._state !== "paused") return;
    this.pausedTotal += this.deps.now() - this.pausedAt;
    for (const recorder of this.recorders.values()) recorder.resume();
    this._state = "recording";
  }

  /** Stops every recorder, waits for the last chunks to be stored and returns the duration. */
  async stop(): Promise<number> {
    if (this._state === "idle" || this._state === "stopped") return this.elapsedMs();
    if (this._state === "recording") this.pausedAt = this.deps.now();
    this._state = "stopped";
    await Promise.all(
      [...this.recorders.values()].map(
        (recorder) =>
          new Promise<void>((resolve) => {
            if (recorder.state === "inactive") {
              resolve();
              return;
            }
            recorder.onstop = () => {
              resolve();
            };
            recorder.stop();
          }),
      ),
    );
    await Promise.all(this.writes.values());
    if (this.failed) throw this.failed;
    return this.elapsedMs();
  }

  private store(kind: TrackKind, data: Blob): void {
    if (data.size === 0) return;
    const index = this.indexes.get(kind) ?? 0;
    this.indexes.set(kind, index + 1);
    const previous = this.writes.get(kind) ?? Promise.resolve();
    const next = previous
      .then(() => this.deps.store.writeChunk(this.projectId, kind, index, data))
      .then(() => {
        if (kind === "screen") this.deps.onProgress?.(this.elapsedMs());
      })
      .catch((error: unknown) => {
        this.fail(
          (error as { name?: unknown } | null)?.name === "QuotaExceededError"
            ? new Error("The browser's storage is full. The recording was stopped.")
            : new Error("A part of the recording could not be saved.", { cause: error }),
        );
      });
    this.writes.set(kind, next);
  }

  private fail(error: Error): void {
    if (this.failed) return;
    this.failed = error;
    this.deps.onError?.(error);
  }
}

/** The real MediaRecorder behind the RecorderLike interface. */
export const createMediaRecorder: RecorderFactory = (stream, options) => {
  const recorder = new MediaRecorder(stream, options);
  const like: RecorderLike = {
    get state() {
      return recorder.state;
    },
    ondataavailable: null,
    onstop: null,
    onerror: null,
    start: (timeslice) => {
      recorder.start(timeslice);
    },
    pause: () => {
      recorder.pause();
    },
    resume: () => {
      recorder.resume();
    },
    stop: () => {
      recorder.stop();
    },
  };
  recorder.addEventListener("dataavailable", (event) => like.ondataavailable?.(event));
  recorder.addEventListener("stop", () => like.onstop?.());
  recorder.addEventListener("error", (event) => like.onerror?.(event));
  return like;
};
