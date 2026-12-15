import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { ALL_FORMATS, FilePathSource, Input } from "mediabunny";
import { blockExternalRequests, recordClip, trackErrors } from "./helpers";

/** Opens the export dialog, picks the settings, exports and returns the downloaded file's path and name. */
async function exportAs(
  page: Page,
  { format, size, fps }: { format: string; size: string; fps: string },
): Promise<{ path: string; name: string }> {
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Export" });
  await dialog.getByRole("button", { name: format, exact: true }).click();
  await dialog.getByRole("button", { name: size, exact: true }).click();
  await dialog.getByRole("button", { name: `${fps} frames per second` }).click();
  const downloading = page.waitForEvent("download", { timeout: 60_000 });
  await dialog.getByRole("button", { name: "Export", exact: true }).click();
  const file = await downloading;
  await expect(dialog.getByRole("status")).toContainText("Saved to your downloads");
  const path = await file.path();
  const name = file.suggestedFilename();
  await dialog.getByRole("button", { name: "Close" }).click();
  return { path, name };
}

/** Duration, video frame count and audio presence of a video file, read by demuxing it in Node. */
async function probe(path: string) {
  const input = new Input({ source: new FilePathSource(path), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    const audio = await input.getPrimaryAudioTrack();
    return {
      duration: await input.computeDuration(),
      frames: video ? (await video.computePacketStats()).packetCount : 0,
      width: video ? await video.getDisplayWidth() : 0,
      height: video ? await video.getDisplayHeight() : 0,
      videoCodec: video ? await video.getCodec() : null,
      audioCodec: audio ? await audio.getCodec() : null,
    };
  } finally {
    input.dispose();
  }
}

/** Loads a file into a <video> on the page, plays it, and returns its duration and its top-left pixel. */
async function playsInBrowser(
  page: Page,
  path: string,
  mime: string,
): Promise<{ duration: number; corner: number[] }> {
  const bytes = [...(await readFile(path))];
  return page.evaluate(
    async ([data, type]) => {
      const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type }));
      const video = document.createElement("video");
      video.muted = true;
      video.src = url;
      await new Promise<void>((resolve, reject) => {
        video.oncanplay = () => {
          resolve();
        };
        video.onerror = () => {
          reject(new Error(`cannot play: ${video.error?.message ?? "unknown"}`));
        };
      });
      // Wait until a frame is actually presented before reading it back.
      const presented = new Promise<void>((resolve) => {
        video.requestVideoFrameCallback(() => {
          resolve();
        });
      });
      await video.play();
      await presented;
      const duration = video.duration;
      video.pause();
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(video, 0, 0);
      const corner = [...(ctx?.getImageData(4, 4, 1, 1).data ?? [])].slice(0, 3);
      URL.revokeObjectURL(url);
      return { duration, corner };
    },
    [bytes, mime] as const,
  );
}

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
    // The default background (the warm end of the Safelight gradient) is in the corner: the look was rendered.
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
