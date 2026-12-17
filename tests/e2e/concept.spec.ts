import { expect, test } from "@playwright/test";
import { makeVideo } from "./fixture-video";
import { expectAccessible, recordClip, trackErrors } from "./helpers";

test.describe("second concept pass", () => {
  test.skip(({ isMobile }) => isMobile, "screen capture needs a computer");
  test.use({ reducedMotion: "reduce" });
  test.setTimeout(90_000);

  test("the microphone meter moves in the top bar, and the screen sound is ducked", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await page.goto("/record");
    await expect(page.getByRole("switch", { name: "Audio ducking" })).toBeChecked();
    await page.getByRole("button", { name: "Check the level" }).click();
    const meter = page.getByRole("banner").getByRole("meter", { name: "Microphone level" });
    await expect(meter).toBeVisible();
    // Chromium's fake microphone beeps: the meter reads something above silence.
    await expect
      .poll(async () => Number(await meter.getAttribute("aria-valuenow")))
      .toBeGreaterThan(5);
    await page.getByRole("button", { name: "Stop the check" }).click();
    await expect(meter).toHaveAttribute("aria-valuetext", "Microphone off");

    await recordClip(page, { seconds: 2, camera: false });
    const ducking = page.locator("summary", { hasText: "Audio ducking" });
    await expect(ducking).toContainText("Medium");
    await ducking.click();
    await expect(page.getByText("went 12 dB quieter while you spoke")).toBeVisible();
    errors.check();
  });

  test("camera ring, watermark redact, zoom curve, preview speed and track zoom", async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await recordClip(page, { seconds: 3, camera: true });
    await page.locator("summary", { hasText: "Advanced" }).click();
    await expect(page.getByRole("switch", { name: "Ring around the bubble" })).toBeChecked();
    await page.getByRole("switch", { name: "Ring around the bubble" }).click();
    await expect(page.getByRole("switch", { name: "Ring around the bubble" })).not.toBeChecked();

    await page.locator("summary", { hasText: "Watermark Redact" }).click();
    const watermark = page.getByRole("switch", { name: "Watermark redact" });
    await watermark.click();
    await expect(page.getByRole("button", { name: /^Blur 1, Pixelate, 0:00/ })).toBeVisible();
    await watermark.click();
    await expect(page.getByRole("button", { name: /^Blur 1,/ })).toHaveCount(0);

    await expect(page.getByTestId("zoom-curve")).toHaveCount(0);
    await page
      .getByRole("toolbar", { name: "Edit" })
      .getByRole("button", { name: "Add zoom" })
      .click();
    await expect(page.getByTestId("zoom-curve")).toBeVisible();

    const rate = page.getByTestId("preview-rate");
    await rate.click();
    await expect(rate).toHaveText("1.2x");

    const scroller = page.getByTestId("timeline-scroller");
    await page.getByRole("button", { name: "Show more detail" }).click();
    await page.getByRole("button", { name: "Show more detail" }).click();
    await expect
      .poll(() => scroller.evaluate((el) => el.scrollWidth > el.clientWidth * 1.5))
      .toBe(true);

    const response = page.getByRole("slider", { name: "Zoom response" });
    await response.focus();
    await page.keyboard.press("ArrowRight");
    await expect(response).toHaveAttribute("aria-valuetext", "Gentle");
    await expectAccessible(page);
    errors.check();
  });

  test("imports a video on a computer too", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("import-file").setInputFiles({
      name: "Clip.webm",
      mimeType: "video/webm",
      buffer: await makeVideo(page, 2),
    });
    await expect(page).toHaveURL(/\/projects\/[\w-]+$/);
    await expect(page.getByRole("heading", { name: "Clip", level: 1 })).toBeAttached();
    await expect(page.locator("summary", { hasText: "Audio ducking" })).toContainText("Off");
    await page.goto("/");
    await page.getByTestId("import-file").setInputFiles({
      name: "notes.webm",
      mimeType: "video/webm",
      buffer: Buffer.from("not a video"),
    });
    await expect(page.getByRole("alert")).toContainText("FrameCraft can read");
  });
});
