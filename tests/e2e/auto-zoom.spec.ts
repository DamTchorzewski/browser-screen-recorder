import { expect, test, type Page } from "@playwright/test";
import { blockExternalRequests, expectAccessible, trackErrors } from "./helpers";

/**
 * Replaces screen sharing with a canvas that looks like a desktop and has a real arrow cursor in it: it moves
 * to a button, clicks (the button lights up), moves across, clicks again. Chrome's own fake screen has no
 * cursor, so this is how the whole Auto-zoom path (decode, track, suggest) runs end to end.
 */
async function fakeDesktopWithCursor(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const stops = [
      { t: 0, x: 200, y: 200 },
      { t: 0.8, x: 420, y: 300 },
      { t: 2.0, x: 420, y: 300, click: true },
      { t: 2.8, x: 980, y: 520 },
      { t: 4.0, x: 980, y: 520, click: true },
      { t: 9, x: 980, y: 520 },
    ];
    // The scene stands still until the test starts it, once the recorder is running: a slow machine
    // takes seconds between sharing and recording, and the clicks must land inside the recording.
    let start = Number.POSITIVE_INFINITY;
    (window as unknown as { startScene: () => void }).startScene = () => {
      start = performance.now();
    };
    function cursorAt(t: number): { x: number; y: number } {
      for (let i = 1; i < stops.length; i++) {
        const a = stops[i - 1];
        const b = stops[i];
        if (!a || !b || t > b.t) continue;
        const k = (t - a.t) / (b.t - a.t);
        const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e };
      }
      return { x: 980, y: 520 };
    }
    function draw(): void {
      if (!ctx) return;
      const t = Math.max(0, (performance.now() - start) / 1000);
      ctx.fillStyle = "#eceef2";
      ctx.fillRect(0, 0, 1280, 720);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(80, 80, 640, 420);
      ctx.fillRect(700, 360, 480, 300);
      ctx.fillStyle = "#3c3f48";
      for (let row = 0; row < 18; row++)
        ctx.fillRect(110, 140 + row * 18, 200 + ((row * 97) % 300), 6);
      // A click turns its button on, and it stays on: one change per click, as with a checkbox.
      const lit = (at: number) => t >= at;
      ctx.fillStyle = lit(2.0) ? "#3c78e6" : "#dde0e6";
      ctx.fillRect(380, 285, 110, 34);
      ctx.fillStyle = lit(4.0) ? "#3c78e6" : "#dde0e6";
      ctx.fillRect(940, 505, 110, 34);
      const c = cursorAt(t);
      ctx.save();
      ctx.translate(Math.round(c.x), Math.round(c.y));
      ctx.beginPath();
      for (const [i, [px, py]] of (
        [
          [0, 0],
          [0, 17],
          [4, 13],
          [7, 20],
          [10, 19],
          [7, 12],
          [12, 12],
        ] as const
      ).entries()) {
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = "#000000";
      ctx.stroke();
      ctx.restore();
      requestAnimationFrame(draw);
    }
    navigator.mediaDevices.getDisplayMedia = () => {
      draw();
      return Promise.resolve(canvas.captureStream(30));
    };
  });
}

test.describe("auto-zoom", () => {
  test.use({ reducedMotion: "reduce" });
  test.skip(({ isMobile }) => isMobile, "screen capture needs a computer");
  test.setTimeout(120_000);

  test("finds the cursor and its clicks in a recording and adds a zoom for each", async ({
    page,
    baseURL,
  }) => {
    const errors = trackErrors(page);
    const network = blockExternalRequests(page, baseURL ?? "");
    await fakeDesktopWithCursor(page);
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
    // Let the first recorded frames arrive, then play the scene (clicks at 2 s and 4 s) to its end.
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      (window as unknown as { startScene: () => void }).startScene();
    });
    await page.waitForTimeout(5500);
    await page.getByRole("button", { name: "Stop and save" }).click();
    await expect(page).toHaveURL(/\/projects\/[\w-]+$/);

    await page.locator("summary", { hasText: "Cursor Follow" }).click();
    await expect(page.getByText("Run Auto-zoom on the timeline")).toBeVisible();
    await page
      .getByRole("toolbar", { name: "Edit" })
      .getByRole("button", { name: "Auto-zoom" })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: /Added 2 zooms from 2 clicks/ }),
    ).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByRole("button", { name: /^Zoom 1, / })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Zoom 2, / })).toBeVisible();

    // The cursor can now be styled, and the controls pass axe.
    await expect(page.getByRole("switch", { name: "Smooth cursor" })).toBeChecked();
    await expectAccessible(page);

    // Undo takes all suggested zooms back in one step.
    await page.getByRole("toolbar", { name: "Edit" }).getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("button", { name: /^Zoom 1, / })).toHaveCount(0);

    errors.check();
    network.check();
  });
});
