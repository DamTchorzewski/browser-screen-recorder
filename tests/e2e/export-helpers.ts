import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { ALL_FORMATS, FilePathSource, Input } from "mediabunny";

/** Opens the export dialog, picks the settings, exports and returns the downloaded file's path and name. */
export async function exportAs(
  page: Page,
  { format, size, fps }: { format: string; size: string; fps: string },
): Promise<{ path: string; name: string }> {
  await page.getByRole("button", { name: /^Export( Studio Cut)?$/ }).click();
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
export async function probe(path: string) {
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
export async function playsInBrowser(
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

/** The exact length in seconds of the one recording in the browser, as the export reads it (the timecode on
 * screen is rounded to tenths, and a busy machine records a little less than asked). */
export async function recordedSeconds(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open("framecraft");
        open.onerror = () => {
          reject(new Error("no database"));
        };
        open.onsuccess = () => {
          const all = open.result.transaction("projects").objectStore("projects").getAll();
          all.onsuccess = () => {
            const [project] = all.result as { durationMs: number }[];
            resolve((project?.durationMs ?? 0) / 1000);
          };
        };
      }),
  );
}
