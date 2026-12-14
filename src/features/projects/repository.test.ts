import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FrameCraftDb, type TrackInfo } from "@/db/schema";
import { MemoryMediaStore } from "@/engine/storage/opfs-store";
import { defaultProjectName, ProjectRepository } from "./repository";

const screen: TrackInfo = {
  kind: "screen",
  mimeType: "video/webm",
  width: 1920,
  height: 1080,
  offsetMs: 0,
  hasAudio: true,
};

let db: FrameCraftDb;
let media: MemoryMediaStore;
let repo: ProjectRepository;
let clock = 0;
let ids = 0;

beforeEach(() => {
  db = new FrameCraftDb(`test-${Math.random()}`);
  media = new MemoryMediaStore();
  clock = Date.UTC(2026, 11, 14, 16, 20);
  ids = 0;
  repo = new ProjectRepository(
    db,
    media,
    () => clock,
    () => `p${++ids}`,
  );
});
afterEach(async () => {
  await db.delete();
});

describe("ProjectRepository", () => {
  it("creates a recording project with a dated name", async () => {
    const project = await repo.create([screen]);
    expect(project.status).toBe("recording");
    expect(project.name).toBe(defaultProjectName(new Date(clock)));
    expect(await repo.get("p1")).toMatchObject({ id: "p1", tracks: [screen] });
  });

  it("finishes with the duration and the stored size", async () => {
    await repo.create([screen]);
    await media.writeChunk("p1", "screen", 0, new Blob(["12345"]));
    clock += 5000;
    await repo.finish("p1", 5000);
    expect(await repo.get("p1")).toMatchObject({ status: "ready", durationMs: 5000, sizeBytes: 5 });
  });

  it("lists the most recently changed first", async () => {
    await repo.create([screen]);
    clock += 1000;
    await repo.create([screen]);
    expect((await repo.list()).map((p) => p.id)).toEqual(["p2", "p1"]);
  });

  it("renames, trimming spaces, and refuses an empty name", async () => {
    await repo.create([screen]);
    await repo.rename("p1", "  Onboarding demo ");
    expect((await repo.get("p1"))?.name).toBe("Onboarding demo");
    await expect(repo.rename("p1", "   ")).rejects.toThrow("needs a name");
  });

  it("removes the metadata and the media", async () => {
    await repo.create([screen]);
    await media.writeChunk("p1", "screen", 0, new Blob(["a"]));
    await repo.remove("p1");
    expect(await repo.get("p1")).toBeUndefined();
    expect(media.chunks.size).toBe(0);
  });

  it("recovers interrupted recordings and drops empty ones", async () => {
    await repo.create([screen]); // p1: has a chunk
    await repo.create([screen]); // p2: nothing was written
    await repo.create([screen]); // p3: still recording in this tab
    await media.writeChunk("p1", "screen", 0, new Blob(["abc"]));
    expect(await repo.recoverInterrupted("p3")).toBe(1);
    expect(await repo.get("p1")).toMatchObject({ status: "interrupted", sizeBytes: 3 });
    expect(await repo.get("p2")).toBeUndefined();
    expect((await repo.get("p3"))?.status).toBe("recording");
  });
});
