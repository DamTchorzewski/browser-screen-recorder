import { expect, test, type Page } from "@playwright/test";
import { blockExternalRequests, expectAccessible, trackErrors } from "./helpers";

/**
 * Replaces screen sharing with a canvas where a bar moves for two seconds, everything stands still for four,
 * and the bar moves again: one quiet part of about four seconds, recorded without sound.
 */
async function fakeDesktopWithPause(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext("2d");
    let start = 0;
    function draw(): void {
      if (!ctx) return;
      const t = (performance.now() - start) / 1000;
      const moving = t < 2 || t >= 6;
      const x = moving ? 100 + ((t * 300) % 900) : 100 + ((2 * 300) % 900);
      ctx.fillStyle = "#eceef2";
      ctx.fillRect(0, 0, 1280, 720);
      ctx.fillStyle = "#3c78e6";
      ctx.fillRect(x, 300, 200, 120);
      requestAnimationFrame(draw);
    }
    navigator.mediaDevices.getDisplayMedia = () => {
      start = performance.now();
      draw();
      return Promise.resolve(canvas.captureStream(30));
    };
  });
}

test.describe("cut quiet parts", () => {
  test.use({ reducedMotion: "reduce" });
  test.skip(({ isMobile }) => isMobile, "screen capture needs a computer");
  test.setTimeout(120_000);

  test("finds the still, silent stretch and cuts it in one undo step", async ({
    page,
    baseURL,
  }) => {
    const errors = trackErrors(page);
    const network = blockExternalRequests(page, baseURL ?? "");
    await fakeDesktopWithPause(page);
    await page.goto("/record");
    for (const name of [
      "Camera bubble",
      "3-second countdown",
      "Microphone",
      "Sound from the screen",
    ]) {
      const toggle = page.getByRole("switch", { name });
      if ((await toggle.getAttribute("aria-checked")) === "true") await toggle.click();
    }
    await page.getByRole("button", { name: "Choose what to share" }).click();
    await expect(page.getByRole("button", { name: "Stop and save" })).toBeEnabled();
    await page.waitForTimeout(8000);
    await page.getByRole("button", { name: "Stop and save" }).click();
    await expect(page).toHaveURL(/\/projects\/[\w-]+$/);

    const toolbar = page.getByRole("toolbar", { name: "Edit" });
    await toolbar.getByRole("button", { name: "Cut quiet parts" }).click();
    const status = page.getByRole("status").filter({ hasText: /quiet part/ });
    await expect(status).toContainText(/Cut 1 quiet part, \d+\.\d s shorter/, { timeout: 60_000 });
    const removed = Number(/(\d+\.\d) s shorter/.exec((await status.textContent()) ?? "")?.[1]);
    // About four still seconds, less the lead-ins kept at each edge.
    expect(removed).toBeGreaterThan(2.4);
    expect(removed).toBeLessThan(4.6);
    await expectAccessible(page);

    // Running it again finds nothing new; one undo brings the whole recording back.
    await toolbar.getByRole("button", { name: "Cut quiet parts" }).click();
    await expect(page.getByText("The quiet parts are already cut.")).toBeVisible({
      timeout: 60_000,
    });
    await toolbar.getByRole("button", { name: "Undo" }).click();
    await toolbar.getByRole("button", { name: "Cut quiet parts" }).click();
    await expect(status).toContainText(/Cut 1 quiet part/, { timeout: 60_000 });
    errors.check();
    network.check();
  });
});
