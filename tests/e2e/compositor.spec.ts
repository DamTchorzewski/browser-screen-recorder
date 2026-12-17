import { expect, test, type Page } from "@playwright/test";
import { blockExternalRequests, recordClip, trackErrors } from "./helpers";

/** The colour of one preview pixel, at a fraction of the canvas size (0..1). */
async function pixel(page: Page, fx: number, fy: number): Promise<[number, number, number]> {
  return page.getByTestId("preview").evaluate(
    (canvas: HTMLCanvasElement, [x, y]) => {
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const ctx = copy.getContext("2d");
      if (!ctx) throw new Error("no 2d context");
      ctx.drawImage(canvas, 0, 0);
      const d = ctx.getImageData(
        Math.min(canvas.width - 1, Math.floor(canvas.width * x)),
        Math.min(canvas.height - 1, Math.floor(canvas.height * y)),
        1,
        1,
      ).data;
      return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0] as [number, number, number];
    },
    [fx, fy] as const,
  );
}

function near(actual: number[], expected: number[], tolerance = 6): boolean {
  return actual.every((v, i) => Math.abs(v - (expected[i] ?? 0)) <= tolerance);
}

/** Waits until the preview has drawn the change just made (it redraws on the next animation frame). */
async function settled(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
}

test.describe("studio look", () => {
  test.use({ reducedMotion: "reduce" });
  test.skip(({ isMobile }) => isMobile, "screen capture needs a computer");

  test("the inspector restyles the preview and the style survives a reload", async ({
    page,
    baseURL,
  }) => {
    const errors = trackErrors(page);
    const network = blockExternalRequests(page, baseURL ?? "");
    await recordClip(page, { seconds: 2, camera: true });

    const preview = page.getByTestId("preview");
    await expect(preview).toBeVisible();
    await expect
      .poll(async () => Number(await preview.getAttribute("data-frames")))
      .toBeGreaterThan(0);
    await expect(preview).toHaveAttribute("aria-label", "Preview, 1920 × 1080");

    // A solid background shows in the padding (under Advanced, which stays open after a reload).
    await page.locator("summary", { hasText: "Advanced" }).click();
    await page.getByRole("button", { name: "Colour" }).click();
    await page.locator("#insp-color").fill("#204060");
    await settled(page);
    expect(near(await pixel(page, 0.01, 0.01), [0x20, 0x40, 0x60])).toBe(true);

    // With no padding the recording fills the corner instead.
    const padding = page.getByRole("slider", { name: "Canvas padding" });
    await padding.focus();
    await page.keyboard.press("Home");
    await settled(page);
    expect(near(await pixel(page, 0.01, 0.01), [0x20, 0x40, 0x60], 20)).toBe(false);

    // A vertical Short.
    await page.getByRole("button", { name: /^9:16/ }).click();
    await expect(preview).toHaveAttribute("aria-label", "Preview, 1080 × 1920");
    const box = await preview.boundingBox();
    expect(box && box.height > box.width).toBe(true);

    // The camera bubble can be hidden; the corner it covered then shows the background.
    await padding.focus();
    await page.keyboard.press("End");
    await page.getByRole("button", { name: "Bottom left" }).click();
    await settled(page);
    const withCamera = await pixel(page, 0.15, 0.93);
    expect(near(withCamera, [0x20, 0x40, 0x60])).toBe(false);
    await page.getByRole("switch", { name: "Show the camera" }).click();
    await settled(page);
    expect(near(await pixel(page, 0.15, 0.93), [0x20, 0x40, 0x60])).toBe(true);

    // Saved a moment after the last change, and back after a reload.
    await page.waitForTimeout(600);
    await page.reload();
    await expect(page.getByRole("button", { name: /^9:16/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("switch", { name: "Show the camera" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await expect(page.locator("#insp-color")).toHaveValue("#204060");

    errors.check();
    network.check();
  });

  test("a blurred recording and an uploaded image work as backgrounds", async ({ page }) => {
    const errors = trackErrors(page);
    await recordClip(page, { seconds: 1, camera: false });
    await page.locator("summary", { hasText: "Advanced" }).click();
    await expect(page.getByRole("switch", { name: "Show the camera" })).toHaveCount(0);

    await page.getByRole("button", { name: "Blur", exact: true }).click();
    await expect(page.getByRole("slider", { name: "Blur" })).toBeVisible();
    await settled(page);

    // A 2 × 2 red PNG as the background image.
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==",
      "base64",
    );
    await page.getByTestId("background-file").setInputFiles({
      name: "red.png",
      mimeType: "image/png",
      buffer: png,
    });
    await expect(page.getByRole("radio", { name: "red.png" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await settled(page);
    const corner = await pixel(page, 0.01, 0.01);
    expect(corner[0]).toBeGreaterThan(200);
    expect(corner[1]).toBeLessThan(60);

    errors.check();
  });
});
