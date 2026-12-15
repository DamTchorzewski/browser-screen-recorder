import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FrameCraftDb } from "@/db/schema";
import { BUILTIN_PRESETS } from "./builtin";
import { PresetRepository } from "./repository";

let db: FrameCraftDb;
let repo: PresetRepository;
let clock = 0;
let ids = 0;

beforeEach(() => {
  db = new FrameCraftDb(`presets-${Math.random()}`);
  clock = 1000;
  ids = 0;
  repo = new PresetRepository(
    db,
    () => (clock += 10),
    () => `s${++ids}`,
  );
});
afterEach(async () => {
  await db.delete();
});

describe("PresetRepository", () => {
  it("keeps the user's presets newest first and deletes them", async () => {
    const [a, b] = BUILTIN_PRESETS;
    if (!a || !b) throw new Error("no presets");
    await repo.add({ ...a, name: "First" });
    await repo.add({ ...b, name: "Second" });
    expect((await repo.list()).map((p) => p.preset.name)).toEqual(["Second", "First"]);
    await repo.remove("s1");
    expect((await repo.list()).map((p) => p.id)).toEqual(["s2"]);
  });

  it("refuses a preset that does not validate", async () => {
    const a = BUILTIN_PRESETS[0];
    if (!a) throw new Error("no presets");
    await expect(repo.add({ ...a, name: "" })).rejects.toThrow();
  });
});
