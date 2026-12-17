import { expect, test } from "@playwright/test";
import { exportAs, probe } from "./export-helpers";
import { makeVideo } from "./fixture-video";
import { expectAccessible, trackErrors } from "./helpers";

test.describe("phone studio", () => {
  test.skip(({ isMobile }) => !isMobile, "the phone layout");
  test.use({ reducedMotion: "reduce" });
  test.setTimeout(120_000);

  test("says a phone browser cannot record the screen and offers the import", async ({ page }) => {
    // A real phone browser has no getDisplayMedia; the emulated one does, so it is taken away.
    await page.addInitScript(() => {
      Object.defineProperty(navigator.mediaDevices, "getDisplayMedia", { value: undefined });
    });
    await page.goto("/record");
    await expect(page.getByText("phone and tablet browsers never can")).toBeVisible();
    await expect(page.getByRole("button", { name: "Import a video" })).toBeVisible();
    await page.goto("/");
    await expect(page.getByRole("link", { name: "New recording" })).toHaveCount(0);
    await expect(page.getByText("This browser cannot capture the screen")).toBeVisible();
  });

  test("imports a video, edits it in the sheets and exports it", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("/");
    const video = await makeVideo(page, 3);
    await page.getByTestId("import-file").setInputFiles({
      name: "Screen recording.webm",
      mimeType: "video/webm",
      buffer: video,
    });
    await expect(page).toHaveURL(/\/projects\/[\w-]+$/);
    await expect(page.getByRole("heading", { name: "Screen recording", level: 1 })).toBeAttached();

    // Its own layout: no app bar, a studio header with Export, the tracks and the tab bar.
    await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
    const tools = page.getByRole("navigation", { name: "Studio tools" });
    for (const name of ["Canvas", "Zoom", "Blur", "Audio", "Presets"])
      await expect(tools.getByRole("button", { name })).toBeVisible();
    await expect(page.getByRole("link", { name: "FrameCraft, back to projects" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Play", exact: true })).toBeEnabled();

    // Canvas sheet: the shape of the frame.
    await tools.getByRole("button", { name: "Canvas" }).click();
    const canvas = page.getByRole("dialog", { name: "Creative Canvas Controls" });
    await expect(canvas).toBeVisible();
    await canvas.getByRole("radio", { name: "1:1" }).click();
    await expect(canvas.getByRole("radio", { name: "1:1" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await canvas.getByRole("radio", { name: "Lagoon" }).click();
    await expectAccessible(page);
    await canvas.getByRole("button", { name: "Close" }).click();
    await expect(canvas).toHaveCount(0);

    // Zoom sheet: a zoom at the playhead draws the curve; Watermark redact adds its region.
    await tools.getByRole("button", { name: "Zoom" }).click();
    const zoom = page.getByRole("dialog", { name: "Auto-Zoom & Smart Redact" });
    await expect(zoom.getByRole("switch", { name: "Cursor follow" })).toBeDisabled();
    await zoom.getByRole("switch", { name: "Watermark redact" }).click();
    await expect(page.getByRole("button", { name: /^Blur 1, Pixelate/ })).toBeVisible();
    await zoom.getByRole("button", { name: "Add a zoom at the playhead" }).click();
    await expect(zoom).toHaveCount(0);
    await expect(page.getByTestId("zoom-curve")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Zoom 1, 2×/ })).toBeVisible();

    // Blur sheet: a second region at the playhead.
    await tools.getByRole("button", { name: "Blur" }).click();
    await page.getByRole("button", { name: "Add blur at the playhead" }).click();
    await expect(page.getByRole("button", { name: /^Blur \d, Blur,/ })).toBeVisible();

    // Audio sheet: the imported sound is there to cut.
    await tools.getByRole("button", { name: "Audio" }).click();
    const sound = page.getByRole("dialog", { name: "Sound" });
    await expect(sound.getByRole("button", { name: "Cut quiet parts" })).toBeEnabled();
    await tools.getByRole("button", { name: "Audio" }).click();
    await expect(sound).toHaveCount(0);

    const mp4 = await exportAs(page, { format: "MP4", size: "720p", fps: "30" });
    const m = await probe(mp4.path);
    expect(m.width).toBe(720);
    expect(m.height).toBe(720);
    expect(Math.abs(m.duration - 3)).toBeLessThan(0.4);
    expect(m.audioCodec).not.toBeNull();
    errors.check();
  });
});
