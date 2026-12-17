import { describe, expect, it } from "vitest";
import {
  addBlur,
  blurBoxAt,
  blursAt,
  MAX_BLURS,
  moveBlur,
  parseBlurs,
  removeBlur,
  setBlurTrack,
  setWatermark,
  updateBlur,
  watermarkOf,
  WATERMARK_BOX,
  type Blur,
} from "./blur";
import { defaultEdit, parseEdit, type Edit } from "./edit";

const base = (): Edit => ({ ...defaultEdit(10), blurs: [] });
const tracked: Blur = {
  id: "t",
  start: 1,
  end: 3,
  mode: "pixelate",
  strength: 0.5,
  tracked: true,
  keys: [
    { t: 1, x: 0.1, y: 0.1, width: 0.2, height: 0.1 },
    { t: 2, x: 0.3, y: 0.2, width: 0.2, height: 0.1 },
  ],
};

describe("smart blur regions", () => {
  it("adds a still region at the playhead, shorter at the end", () => {
    const { edit, id } = addBlur(base(), 2, 10);
    expect(edit.blurs).toHaveLength(1);
    expect(edit.blurs[0]).toMatchObject({ id, start: 2, end: 5, tracked: false, mode: "blur" });
    const late = addBlur(base(), 9.5, 10).edit.blurs[0];
    expect(late?.start).toBeCloseTo(7);
    expect(late?.end).toBeCloseTo(10);
  });

  it("glides between keys and holds before and after them", () => {
    expect(blurBoxAt(tracked, 0.5).x).toBeCloseTo(0.1);
    expect(blurBoxAt(tracked, 1.5).x).toBeCloseTo(0.2);
    expect(blurBoxAt(tracked, 1.5).y).toBeCloseTo(0.15);
    expect(blurBoxAt(tracked, 2.9).x).toBeCloseTo(0.3);
  });

  it("draws only the regions of the moment, at most MAX_BLURS", () => {
    const edit: Edit = { ...base(), blurs: [tracked] };
    expect(blursAt(edit, 0.5)).toEqual([]);
    expect(blursAt(edit, 1.5)[0]).toMatchObject({ mode: "pixelate", strength: 0.5 });
    expect(blursAt(edit, 3)).toEqual([]);
    let many = base();
    for (let i = 0; i < MAX_BLURS + 3; i++) many = addBlur(many, 0, 10).edit;
    expect(blursAt(many, 1)).toHaveLength(MAX_BLURS);
  });

  it("moves a still region and shifts a tracked path", () => {
    const { edit, id } = addBlur(base(), 0, 10);
    const moved = moveBlur(edit, id, 1, { x: 0.5, y: 0.5, width: 0.1, height: 0.1 });
    expect(moved.blurs[0]?.keys).toEqual([{ t: 1, x: 0.5, y: 0.5, width: 0.1, height: 0.1 }]);

    const path: Edit = { ...base(), blurs: [tracked] };
    const shifted = moveBlur(path, "t", 1, { x: 0.2, y: 0.1, width: 0.2, height: 0.1 });
    expect(shifted.blurs[0]?.keys.map((k) => k.x)).toEqual([
      expect.closeTo(0.2),
      expect.closeTo(0.4),
    ]);
  });

  it("keeps boxes in the frame", () => {
    const { edit, id } = addBlur(base(), 0, 10);
    const out = moveBlur(edit, id, 0, { x: 0.95, y: -0.2, width: 0.2, height: 0.2 });
    expect(out.blurs[0]?.keys[0]).toMatchObject({ x: 0.8, y: 0 });
  });

  it("changes time, mode and strength within bounds", () => {
    const { edit, id } = addBlur(base(), 2, 10);
    const e = updateBlur(edit, id, { end: 40, mode: "pixelate", strength: 3 }, 10);
    expect(e.blurs[0]).toMatchObject({ end: 10, mode: "pixelate", strength: 1 });
    expect(updateBlur(e, id, { start: 20 }, 10).blurs[0]?.start).toBeCloseTo(9.9);
  });

  it("takes the tracker's path and removes regions", () => {
    const { edit, id } = addBlur(base(), 0, 10);
    const t = setBlurTrack(edit, id, [
      { t: 0.2, x: 0.2, y: 0.2, width: 0.1, height: 0.1 },
      { t: 0.1, x: 0.1, y: 0.1, width: 0.1, height: 0.1 },
    ]);
    expect(t.blurs[0]?.tracked).toBe(true);
    expect(t.blurs[0]?.keys.map((k) => k.t)).toEqual([0.1, 0.2]);
    expect(removeBlur(t, id).blurs).toEqual([]);
    expect(removeBlur(t, "nope")).toBe(t);
  });

  it("repairs stored regions and keeps old edits without them", () => {
    expect(parseBlurs(undefined, 10)).toEqual([]);
    expect(parseBlurs([{ id: "bad" }, { ...tracked, end: 20 }], 2.5)[0]?.end).toBe(2.5);
    const old = parseEdit({ segments: [{ id: "a", start: 0, end: 5, speed: 1 }], zooms: [] }, 5);
    expect(old.blurs).toEqual([]);
    const broken = parseEdit(
      { segments: [{ id: "a", start: 0, end: 5, speed: 1 }], zooms: [], blurs: [{ id: 1 }] },
      5,
    );
    expect(broken.segments).toHaveLength(1);
    expect(broken.blurs).toEqual([]);
  });
});

describe("watermark redact", () => {
  const empty = { segments: [{ id: "s", start: 0, end: 12, speed: 1 }], zooms: [], blurs: [] };

  it("covers the whole recording with one still box in a corner", () => {
    const { edit, id } = setWatermark(empty, true, 12);
    const w = watermarkOf(edit);
    expect(w?.id).toBe(id);
    expect(w).toMatchObject({ start: 0, end: 12, watermark: true, tracked: false });
    expect(blursAt(edit, 11.9)).toHaveLength(1);
    expect(blursAt(edit, 0)[0]).toMatchObject(WATERMARK_BOX);
  });

  it("is added once and removed again, other regions untouched", () => {
    const withBlur = addBlur(empty, 2, 12).edit;
    const on = setWatermark(withBlur, true, 12).edit;
    expect(setWatermark(on, true, 12).edit).toBe(on);
    const off = setWatermark(on, false, 12).edit;
    expect(off.blurs).toHaveLength(1);
    expect(watermarkOf(off)).toBeUndefined();
    expect(parseBlurs(on.blurs, 12).filter((b) => b.watermark)).toHaveLength(1);
  });
});
