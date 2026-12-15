import { describe, expect, it } from "vitest";
import {
  addZoom,
  defaultEdit,
  type Edit,
  MIN_LENGTH,
  outputDuration,
  outputToSource,
  parseEdit,
  playableFrom,
  removeSegment,
  removeZoom,
  setSpeed,
  sourceToOutput,
  splitAt,
  trimSegment,
  updateZoom,
  zoomAt,
  zoomView,
} from "./edit";

const seg = (id: string, start: number, end: number, speed = 1) => ({ id, start, end, speed });

/** 0–2 at 1×, cut 2–4, 4–8 at 2×: 2 s + 2 s = 4 s of output. */
const cut: Edit = { segments: [seg("a", 0, 2), seg("b", 4, 8, 2)], zooms: [], blurs: [] };

describe("edit model", () => {
  it("starts as the whole recording", () => {
    const edit = defaultEdit(10);
    expect(edit.segments).toHaveLength(1);
    expect(outputDuration(edit)).toBe(10);
  });

  it("falls back to the default for missing or broken data and repairs overlaps", () => {
    expect(parseEdit(undefined, 5).segments[0]).toMatchObject({ start: 0, end: 5 });
    expect(parseEdit({ segments: [] }, 5).segments).toHaveLength(1);
    const repaired = parseEdit({ segments: [seg("b", 3, 9), seg("a", 0, 4)], zooms: [] }, 6);
    expect(repaired.segments.map((s) => [s.start, s.end])).toEqual([
      [0, 4],
      [4, 6],
    ]);
  });

  it("maps between source and output time across cuts and speed", () => {
    expect(outputDuration(cut)).toBe(4);
    expect(sourceToOutput(cut, 1)).toBe(1);
    expect(sourceToOutput(cut, 3)).toBeNull();
    expect(sourceToOutput(cut, 6)).toBe(3);
    expect(outputToSource(cut, 1).source).toBe(1);
    expect(outputToSource(cut, 3)).toMatchObject({ source: 6, segment: { id: "b" } });
    expect(outputToSource(cut, 99).source).toBe(8);
  });

  it("skips cuts during playback and stops after the last segment", () => {
    expect(playableFrom(cut, 1)?.source).toBe(1);
    expect(playableFrom(cut, 2.5)?.source).toBe(4);
    expect(playableFrom(cut, 8)).toBeNull();
  });

  it("splits a segment, but not right at its edge", () => {
    const split = splitAt(cut, 6);
    expect(split.segments.map((s) => [s.start, s.end, s.speed])).toEqual([
      [0, 2, 1],
      [4, 6, 2],
      [6, 8, 2],
    ]);
    expect(new Set(split.segments.map((s) => s.id)).size).toBe(3);
    expect(splitAt(cut, 4 + MIN_LENGTH / 2)).toBe(cut);
    expect(splitAt(cut, 3)).toBe(cut);
  });

  it("removes segments but always keeps one", () => {
    const one = removeSegment(cut, "a");
    expect(one.segments.map((s) => s.id)).toEqual(["b"]);
    expect(removeSegment(one, "b")).toBe(one);
  });

  it("trims within the neighbours and the recording", () => {
    expect(trimSegment(cut, "b", "start", 1, 10).segments[1]?.start).toBe(2);
    expect(trimSegment(cut, "b", "end", 20, 10).segments[1]?.end).toBe(10);
    expect(trimSegment(cut, "a", "end", -5, 10).segments[0]?.end).toBeCloseTo(MIN_LENGTH);
  });

  it("changes the speed of one segment", () => {
    const fast = setSpeed(cut, "a", 2);
    expect(outputDuration(fast)).toBe(3);
    expect(setSpeed(cut, "a", 100).segments[0]?.speed).toBe(8);
  });

  it("adds zooms where there is room and keeps them apart", () => {
    let edit = addZoom(cut, 1, 8);
    expect(edit.zooms[0]).toMatchObject({ start: 1, end: 3, scale: 2 });
    expect(addZoom(edit, 2, 8)).toBe(edit);
    edit = addZoom(edit, 7.5, 8);
    expect(edit.zooms[1]).toMatchObject({ start: 6, end: 8 });
    const firstId = edit.zooms[0]?.id ?? "";
    const moved = updateZoom(edit, firstId, { end: 7 }, 8);
    expect(moved.zooms[0]?.end).toBe(6);
    expect(removeZoom(moved, firstId).zooms).toHaveLength(1);
  });

  it("eases a zoom in and out and holds it in between", () => {
    const edit: Edit = {
      segments: [seg("a", 0, 10)],
      zooms: [{ id: "z", start: 2, end: 6, scale: 2, x: 0.25, y: 0.75 }],
      blurs: [],
    };
    expect(zoomAt(edit, 1).scale).toBe(1);
    expect(zoomAt(edit, 2).scale).toBe(1);
    const halfway = zoomAt(edit, 2.3);
    expect(halfway.scale).toBeCloseTo(1.5);
    expect(zoomAt(edit, 4)).toEqual({ scale: 2, x: 0.25, y: 0.75 });
    expect(zoomAt(edit, 5.99).scale).toBeCloseTo(1, 1);
  });

  it("moves straight between two zooms that touch", () => {
    const edit: Edit = {
      segments: [seg("a", 0, 10)],
      zooms: [
        { id: "a", start: 1, end: 3, scale: 2, x: 0.2, y: 0.2 },
        { id: "b", start: 3, end: 5, scale: 3, x: 0.8, y: 0.8 },
      ],
      blurs: [],
    };
    expect(zoomAt(edit, 2.99).scale).toBe(2);
    expect(zoomAt(edit, 3).scale).toBe(2);
    expect(zoomAt(edit, 3.3).scale).toBeCloseTo(2.5);
  });

  it("keeps the zoom view inside the frame", () => {
    expect(zoomView({ scale: 2, x: 0.5, y: 0.5 })).toEqual({
      x: 0.25,
      y: 0.25,
      width: 0.5,
      height: 0.5,
    });
    expect(zoomView({ scale: 2, x: 0, y: 1 })).toEqual({ x: 0, y: 0.5, width: 0.5, height: 0.5 });
    expect(zoomView({ scale: 1, x: 0.9, y: 0.1 })).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });
});
