import { describe, expect, it } from "vitest";
import { withSuggestedZooms } from "../analysis/suggest";
import {
  autoZoomOf,
  DEFAULT_AUTO_ZOOM,
  defaultEdit,
  followFocus,
  parseEdit,
  removeAutoZooms,
  setAutoZoom,
  zoomAt,
  zoomCurve,
  type Edit,
} from "./edit";

const zoom = (id: string, start: number, end: number, auto = false) => ({
  id,
  start,
  end,
  scale: 2,
  x: 0.5,
  y: 0.5,
  ...(auto ? { auto: true } : {}),
});
const edit: Edit = {
  segments: [{ id: "s", start: 0, end: 10, speed: 1 }],
  zooms: [zoom("hand", 1, 3), zoom("auto", 5, 8, true)],
  blurs: [],
};

describe("Auto-zoom options", () => {
  it("defaults on edits that have none and survives a round trip", () => {
    expect(autoZoomOf(edit)).toEqual(DEFAULT_AUTO_ZOOM);
    const set = setAutoZoom(edit, { follow: true, ramp: 1 });
    expect(parseEdit(set, 10).autoZoom).toEqual({ scale: null, ramp: 1, follow: true });
    expect(parseEdit({ ...set, autoZoom: { ramp: "x" } }, 10).autoZoom).toBeUndefined();
  });

  it("sets the level of the zooms Auto-zoom added, not of those made by hand", () => {
    const next = setAutoZoom(edit, { scale: 1.35 });
    expect(next.zooms.map((z) => z.scale)).toEqual([2, 1.35]);
    expect(setAutoZoom(edit, { scale: 9 }).autoZoom?.scale).toBe(4);
  });

  it("removes only the Auto-zoom zooms", () => {
    expect(removeAutoZooms(edit).zooms.map((z) => z.id)).toEqual(["hand"]);
    const none = { ...edit, zooms: [zoom("hand", 1, 3)] };
    expect(removeAutoZooms(none)).toBe(none);
  });

  it("uses the response as the ramp time", () => {
    const slow = setAutoZoom(edit, { ramp: 1 });
    // 0.5 s into a zoom: still moving with a 1 s ramp, already there with the 0.3 s one.
    expect(zoomAt(slow, 1.5).scale).toBeLessThan(2);
    expect(zoomAt(setAutoZoom(edit, { ramp: 0.3 }), 1.5).scale).toBe(2);
  });

  it("adds new suggestions at the chosen level, marked as Auto-zoom", () => {
    const base = setAutoZoom(defaultEdit(10), { scale: 2.5 });
    const next = withSuggestedZooms(
      base,
      [{ start: 1, end: 3, scale: 1.6, x: 0.2, y: 0.2 }],
      (x, y) => ({
        x,
        y,
      }),
    );
    expect(next.zooms[0]).toMatchObject({ scale: 2.5, auto: true });
  });
});

describe("cursor follow", () => {
  it("looks at the focus only while zoomed in", () => {
    expect(followFocus({ scale: 1, x: 0.5, y: 0.5 }, { x: 0.9, y: 0.1 })).toEqual({
      scale: 1,
      x: 0.5,
      y: 0.5,
    });
    expect(followFocus({ scale: 2, x: 0.5, y: 0.5 }, { x: 0.9, y: 1.4 })).toEqual({
      scale: 2,
      x: 0.9,
      y: 1,
    });
    expect(followFocus({ scale: 2, x: 0.3, y: 0.5 }, null).x).toBe(0.3);
  });
});

describe("zoom curve", () => {
  it("samples the level along the recording with keys at the ramps", () => {
    const { points, keys } = zoomCurve(edit, 10, 101);
    expect(points).toHaveLength(101);
    expect(points[0]).toEqual({ t: 0, scale: 1 });
    expect(points[20]?.scale).toBe(2);
    expect(points[40]?.scale).toBe(1);
    expect(keys.map((k) => k.t)).toEqual([1, 1.6, 2.4, 3, 5, 5.6, 7.4, 8]);
    expect(keys.map((k) => k.scale)).toEqual([1, 2, 2, 1, 1, 2, 2, 1]);
  });
});
