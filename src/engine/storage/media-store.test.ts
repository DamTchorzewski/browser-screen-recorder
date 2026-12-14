import { describe, expect, it } from "vitest";
import { chunkName, orderChunks } from "./media-store";
import { MemoryMediaStore } from "./opfs-store";

describe("chunk names", () => {
  it("pad to six digits so they sort in order", () => {
    expect(chunkName(7)).toBe("000007.chunk");
    expect(orderChunks(["000010.chunk", "000002.chunk", ".crswap", "000001.chunk"])).toEqual([
      "000001.chunk",
      "000002.chunk",
      "000010.chunk",
    ]);
  });
});

describe("MemoryMediaStore", () => {
  it("joins the chunks of a track in recording order", async () => {
    const store = new MemoryMediaStore();
    await store.writeChunk("p1", "screen", 2, new Blob(["c"]));
    await store.writeChunk("p1", "screen", 0, new Blob(["a"]));
    await store.writeChunk("p1", "screen", 1, new Blob(["b"]));
    await store.writeChunk("p1", "camera", 0, new Blob(["x"]));
    const track = await store.readTrack("p1", "screen", "video/webm");
    expect(await track?.text()).toBe("abc");
    expect(track?.type).toBe("video/webm");
    expect(await store.countChunks("p1", "screen")).toBe(3);
    expect(await store.size("p1")).toBe(4);
  });

  it("forgets a deleted project only", async () => {
    const store = new MemoryMediaStore();
    await store.writeChunk("p1", "screen", 0, new Blob(["a"]));
    await store.writeChunk("p2", "screen", 0, new Blob(["b"]));
    await store.deleteProject("p1");
    expect(await store.readTrack("p1", "screen", "video/webm")).toBeNull();
    expect(await store.countChunks("p2", "screen")).toBe(1);
  });
});
