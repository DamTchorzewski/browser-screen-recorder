import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FrameCraftDb, type TrackInfo } from "@/db/schema";
import { defaultStyle } from "@/engine/compositor/style";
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

  it("saves a valid style and refuses an invalid one", async () => {
    await repo.create([screen]);
    const style = { ...defaultStyle(), padding: 12 };
    await repo.setStyle("p1", style);
    expect((await repo.get("p1"))?.style).toEqual(style);
    await expect(repo.setStyle("p1", { ...style, padding: -1 })).rejects.toThrow();
  });

  it("keeps a background image while a project uses it", async () => {
    const img = {
      kind: "background" as const,
      name: "a.png",
      blob: new Blob(["x"]),
      width: 4,
      height: 3,
    };
    await repo.create([screen]); // p1
    await repo.create([screen]); // p2
    const assetId = await repo.addAsset(img); // p3 (the id counter is shared)
    const style = { ...defaultStyle(), background: { kind: "image" as const, assetId } };
    await repo.setStyle("p1", style);
    await repo.setStyle("p2", style);
    await repo.remove("p1");
    expect(await repo.getAsset(assetId)).toBeDefined();
    await repo.remove("p2");
    expect(await repo.getAsset(assetId)).toBeUndefined();
  });
});

describe("importing a video", () => {
  const probed = {
    mimeType: "video/mp4",
    width: 1170,
    height: 2532,
    durationMs: 4200,
    hasAudio: true,
  };

  it("stores the file as the screen track of a ready project named after it", async () => {
    const file = Object.assign(new Blob(["video bytes"], { type: "video/mp4" }), {
      name: "Screen Recording 2026.mp4",
    });
    const project = await repo.importVideo(file, probed);
    expect(project).toMatchObject({
      name: "Screen Recording 2026",
      status: "ready",
      durationMs: 4200,
      imported: true,
      sizeBytes: file.size,
    });
    expect(project.tracks).toEqual([
      {
        kind: "screen",
        mimeType: "video/mp4",
        width: 1170,
        height: 2532,
        offsetMs: 0,
        hasAudio: true,
      },
    ]);
    const stored = await media.readTrack(project.id, "screen", "video/mp4");
    expect(await stored?.text()).toBe("video bytes");
    expect(await repo.get(project.id)).toMatchObject({ status: "ready" });
  });

  it("falls back to a dated name for a file without one", async () => {
    const project = await repo.importVideo(new Blob(["x"]), probed);
    expect(project.name).toBe(defaultProjectName(new Date(clock)));
  });
});
