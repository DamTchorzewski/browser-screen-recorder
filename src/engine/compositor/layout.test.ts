import { describe, expect, it } from "vitest";
import { cameraCrop, computeLayout, fitContain, fitCover, outputSize } from "./layout";
import { defaultStyle, type ProjectStyle } from "./style";

const FHD = { width: 1920, height: 1080 };

function style(patch: Partial<ProjectStyle> = {}): ProjectStyle {
  return { ...defaultStyle(), ...patch };
}

describe("outputSize", () => {
  it("gives the standard sizes of each preset at 1080p", () => {
    expect(outputSize("16:9", FHD)).toEqual({ width: 1920, height: 1080 });
    expect(outputSize("9:16", FHD)).toEqual({ width: 1080, height: 1920 });
    expect(outputSize("1:1", FHD)).toEqual({ width: 1080, height: 1080 });
    expect(outputSize("4:5", FHD)).toEqual({ width: 1080, height: 1350 });
  });

  it("keeps the recording's ratio for source and rounds to even pixels", () => {
    expect(outputSize("source", { width: 1440, height: 900 })).toEqual({
      width: 1728,
      height: 1080,
    });
    expect(outputSize("source", { width: 1001, height: 1000 }, 721)).toEqual({
      width: 722,
      height: 722,
    });
  });

  it("scales with the short side", () => {
    expect(outputSize("16:9", FHD, 2160)).toEqual({ width: 3840, height: 2160 });
    expect(outputSize("9:16", FHD, 720)).toEqual({ width: 720, height: 1280 });
  });
});

describe("fitContain and fitCover", () => {
  const box = { x: 10, y: 20, width: 200, height: 100 };

  it("letterboxes a tall source and centres it", () => {
    expect(fitContain({ width: 50, height: 100 }, box)).toEqual({
      x: 85,
      y: 20,
      width: 50,
      height: 100,
    });
  });

  it("covers the box and crops the overflow evenly", () => {
    expect(fitCover({ width: 50, height: 100 }, box)).toEqual({
      x: 10,
      y: -130,
      width: 200,
      height: 400,
    });
  });

  it("returns an empty centred rect for an empty source", () => {
    expect(fitContain({ width: 0, height: 0 }, box)).toEqual({
      x: 110,
      y: 70,
      width: 0,
      height: 0,
    });
  });
});

describe("computeLayout", () => {
  it("fits a 16:9 recording inside the padding of a 16:9 frame", () => {
    const layout = computeLayout(style({ padding: 108 }), FHD, FHD, null);
    // 108 pt = 108 px at 1080p; the height limits the fit: 1080 - 216 = 864, width 864 * 16/9 = 1536.
    expect(layout.window).toEqual({ x: 192, y: 108, width: 1536, height: 864 });
  });

  it("scales points with the output", () => {
    const small = computeLayout(
      style({ padding: 108, radius: 20 }),
      FHD,
      { width: 960, height: 540 },
      null,
    );
    expect(small.window).toEqual({ x: 96, y: 54, width: 768, height: 432 });
    expect(small.radius).toBe(10);
  });

  it("centres a wide recording in a vertical Short", () => {
    const out = outputSize("9:16", FHD);
    const layout = computeLayout(style({ padding: 54 }), FHD, out, null);
    expect(layout.window.width).toBeCloseTo(1080 - 108);
    expect(layout.window.y + layout.window.height / 2).toBeCloseTo(960);
  });

  it("never lets the padding swallow the window", () => {
    const layout = computeLayout(style({ padding: 300 }), FHD, { width: 600, height: 600 }, null);
    expect(layout.window.width).toBeGreaterThan(0);
    expect(layout.window.height).toBeGreaterThan(0);
  });

  it("clamps the radius to half of the window", () => {
    const layout = computeLayout(
      style({ padding: 0, radius: 120 }),
      { width: 100, height: 100 },
      { width: 100, height: 100 },
      null,
    );
    expect(layout.radius).toBeLessThanOrEqual(50);
  });

  it("turns the shadow off at size 0 and drops it below the window otherwise", () => {
    expect(
      computeLayout(style({ shadow: { size: 0, opacity: 1 } }), FHD, FHD, null).shadow,
    ).toEqual({
      blur: 0,
      offsetY: 0,
      opacity: 0,
    });
    const s = computeLayout(style({ shadow: { size: 60, opacity: 0.5 } }), FHD, FHD, null).shadow;
    expect(s.blur).toBe(60);
    expect(s.offsetY).toBeGreaterThan(0);
    expect(s.opacity).toBe(0.5);
  });

  it("puts the camera bubble in the chosen corner with a margin", () => {
    const cam = { width: 1280, height: 720 };
    const base = defaultStyle();
    const br = computeLayout(base, FHD, FHD, cam).camera;
    expect(br?.rect).toEqual({ x: 1920 - 40 - 240, y: 1080 - 40 - 240, width: 240, height: 240 });
    expect(br?.radius).toBe(120);
    const tl = computeLayout(
      { ...base, camera: { ...base.camera, position: "top-left", shape: "square" } },
      FHD,
      FHD,
      cam,
    ).camera;
    expect(tl?.rect).toEqual({ x: 40, y: 40, width: 240, height: 240 });
    expect(tl?.radius).toBe(0);
  });

  it("leaves the camera out when it is hidden or was not recorded", () => {
    const base = defaultStyle();
    expect(computeLayout(base, FHD, FHD, null).camera).toBeNull();
    expect(
      computeLayout({ ...base, camera: { ...base.camera, visible: false } }, FHD, FHD, {
        width: 640,
        height: 480,
      }).camera,
    ).toBeNull();
  });
});

describe("cameraCrop", () => {
  it("takes the centred square of a landscape and a portrait camera", () => {
    expect(cameraCrop({ width: 1600, height: 900 })).toEqual({
      x: (1 - 900 / 1600) / 2,
      y: 0,
      width: 900 / 1600,
      height: 1,
    });
    expect(cameraCrop({ width: 900, height: 1600 })).toEqual({
      x: 0,
      y: (1 - 900 / 1600) / 2,
      width: 1,
      height: 900 / 1600,
    });
  });
});

describe("camera ring", () => {
  const cam = { width: 1280, height: 720 };
  it("draws a ring that scales with the bubble, and none when it is off", () => {
    const on = computeLayout(style(), FHD, FHD, cam).camera;
    expect(on?.ring).toBeCloseTo(240 * 0.035);
    const off = computeLayout(
      style({ camera: { ...defaultStyle().camera, ring: false } }),
      FHD,
      FHD,
      cam,
    );
    expect(off.camera?.ring).toBe(0);
  });

  it("is on for styles saved before the ring existed", async () => {
    const { parseStyle } = await import("./style");
    const old = {
      ...defaultStyle(),
      camera: { visible: true, position: "top-left", shape: "circle", size: 200 },
    };
    expect(parseStyle(old).camera.ring).toBe(true);
  });
});
