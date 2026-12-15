import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { exportAs, playsInBrowser, probe } from "./export-helpers";
import { blockExternalRequests, recordClip, trackErrors } from "./helpers";

test.describe("export", () => {
  test.use({ reducedMotion: "reduce" });
  test.skip(({ isMobile }) => isMobile, "screen capture needs a computer");
  test.setTimeout(120_000);

  test("exports MP4 and WebM with the right duration, frames and sound, and they play", async ({
    page,
    baseURL,
  }) => {
    const errors = trackErrors(page);
    const network = blockExternalRequests(page, baseURL ?? "");
    await recordClip(page, { seconds: 2, camera: true });
    const projectSeconds = Number(
      (await page.getByText(/^\d:\d\d\.\d \/ \d:\d\d\.\d$/).textContent())
        ?.split("/")[1]
        ?.split(":")[1],
    );

    const mp4 = await exportAs(page, { format: "MP4", size: "720p", fps: "30" });
    expect(mp4.name).toMatch(/^Recording, .+\.mp4$/);
    const m = await probe(mp4.path);
    expect(m.width).toBe(1280);
    expect(m.height).toBe(720);
    // The timecode shows tenths, so the expected count is exact to about two frames.
    expect(Math.abs(m.frames - projectSeconds * 30)).toBeLessThanOrEqual(2);
    expect(Math.abs(m.duration - projectSeconds)).toBeLessThan(0.15);
    expect(m.audioCodec).not.toBeNull();
    const played = await playsInBrowser(page, mp4.path, "video/mp4");
    expect(Math.abs(played.duration - projectSeconds)).toBeLessThan(0.2);
    // The default background (the coral end of the Ember gradient) is in the corner: the look was rendered.
    expect(played.corner[0]).toBeGreaterThan(190);
    expect(played.corner[2]).toBeLessThan(130);

    const webm = await exportAs(page, { format: "WebM", size: "720p", fps: "24" });
    const w = await probe(webm.path);
    expect(w.videoCodec).toMatch(/vp9|vp8|av1/);
    expect(w.audioCodec).toBe("opus");
    expect(Math.abs(w.frames - projectSeconds * 24)).toBeLessThanOrEqual(2);
    expect(
      Math.abs((await playsInBrowser(page, webm.path, "video/webm")).duration - projectSeconds),
    ).toBeLessThan(0.2);

    errors.check();
    network.check();
  });

  test("exports a looping GIF and an export can be cancelled", async ({ page }) => {
    const errors = trackErrors(page);
    await recordClip(page, { seconds: 2, camera: false });

    const gif = await exportAs(page, { format: "GIF", size: "360p", fps: "10" });
    const bytes = await readFile(gif.path);
    expect(bytes.subarray(0, 6).toString("latin1")).toBe("GIF89a");
    expect(bytes.toString("latin1")).toContain("NETSCAPE2.0");
    // One graphic control extension per frame: about 10 frames per second of the clip.
    const frames = bytes.toString("latin1").split("\x21\xf9\x04").length - 1;
    expect(frames).toBeGreaterThanOrEqual(18);
    expect(frames).toBeLessThanOrEqual(23);

    // A 4K 60 fps export is slow enough to cancel.
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Export" });
    await dialog.getByRole("button", { name: "MP4", exact: true }).click();
    await dialog.getByRole("button", { name: "4K", exact: true }).click();
    await dialog.getByRole("button", { name: "60 frames per second" }).click();
    await dialog.getByRole("button", { name: "Export", exact: true }).click();
    await expect(dialog.getByRole("progressbar", { name: "Export progress" })).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog.getByRole("button", { name: "Export", exact: true })).toBeVisible();

    errors.check();
  });
});
