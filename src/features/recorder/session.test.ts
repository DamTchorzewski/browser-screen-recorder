import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryMediaStore } from "@/engine/storage/opfs-store";
import { RecordingSession, type RecorderLike, type SessionDeps } from "./session";

class FakeRecorder implements RecorderLike {
  state: RecorderLike["state"] = "inactive";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  start(): void {
    this.state = "recording";
  }
  pause(): void {
    this.state = "paused";
  }
  resume(): void {
    this.state = "recording";
  }
  stop(): void {
    this.emit("last");
    this.state = "inactive";
    queueMicrotask(() => this.onstop?.());
  }
  emit(text: string): void {
    this.ondataavailable?.({ data: new Blob([text]) });
  }
}

const stream = {} as MediaStream;
let clock: number;
let store: MemoryMediaStore;
let recorders: FakeRecorder[];
let deps: SessionDeps;

beforeEach(() => {
  clock = 1000;
  store = new MemoryMediaStore();
  recorders = [];
  deps = {
    store,
    now: () => clock,
    createRecorder: () => {
      const r = new FakeRecorder();
      recorders.push(r);
      return r;
    },
  };
});

function session(): RecordingSession {
  return new RecordingSession(
    "p1",
    [
      { kind: "screen", stream, mimeType: "video/webm" },
      { kind: "camera", stream, mimeType: "video/webm" },
    ],
    deps,
  );
}

describe("RecordingSession", () => {
  it("stores every chunk of every track in order", async () => {
    const s = session();
    s.start();
    const [screen, camera] = recorders as [FakeRecorder, FakeRecorder];
    screen.emit("a");
    camera.emit("x");
    screen.emit("b");
    clock += 3000;
    expect(await s.stop()).toBe(3000);
    expect(await (await store.readTrack("p1", "screen", "video/webm"))?.text()).toBe("ablast");
    expect(await (await store.readTrack("p1", "camera", "video/webm"))?.text()).toBe("xlast");
  });

  it("leaves the pauses out of the duration", async () => {
    const s = session();
    s.start();
    clock += 2000;
    s.pause();
    expect(recorders.every((r) => r.state === "paused")).toBe(true);
    clock += 10_000;
    expect(s.elapsedMs()).toBe(2000);
    s.resume();
    clock += 1500;
    expect(s.elapsedMs()).toBe(3500);
    expect(await s.stop()).toBe(3500);
  });

  it("reports progress after each stored screen chunk", async () => {
    const onProgress = vi.fn();
    deps.onProgress = onProgress;
    const s = session();
    s.start();
    clock += 1000;
    recorders[0]?.emit("a");
    await s.stop();
    expect(onProgress).toHaveBeenCalledWith(1000);
  });

  it("skips empty chunks", async () => {
    const s = session();
    s.start();
    recorders[0]?.ondataavailable?.({ data: new Blob([]) });
    await s.stop();
    expect(await store.countChunks("p1", "screen")).toBe(1);
  });

  it("turns a full disk into a clear error", async () => {
    const onError = vi.fn();
    deps.onError = onError;
    deps.store = {
      writeChunk: () => Promise.reject(new DOMException("full", "QuotaExceededError")),
    } as unknown as SessionDeps["store"];
    const s = session();
    s.start();
    recorders[0]?.emit("a");
    await expect(s.stop()).rejects.toThrow("storage is full");
    expect(onError).toHaveBeenCalledOnce();
  });

  it("cannot start twice", () => {
    const s = session();
    s.start();
    expect(() => {
      s.start();
    }).toThrow("cannot start");
  });
});
