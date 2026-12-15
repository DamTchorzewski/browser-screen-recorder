import { expect, test, type Page } from "@playwright/test";
import { blockExternalRequests, expectAccessible, trackErrors } from "./helpers";

/** The secret on the fake desktop: a chip with an address that slides right, in recording pixels. */
const SECRET = { width: 240, height: 40, y: 330 };
const secretX = (t: number) => 160 + Math.min(4, Math.max(0, t)) * 180;

/**
 * Replaces screen sharing with a canvas desktop on which an e-mail address slides from left to right: the
 * moving-box fixture of the plan, recorded through the real path (MediaRecorder, decode, track).
 */
async function fakeDesktopWithSecret(page: Page): Promise<void> {
  await page.addInitScript(
    ({ secret, from, speed }) => {
      const canvas = document.createElement("canvas");
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      let start = 0;
      function draw(): void {
        if (!ctx) return;
        const t = Math.max(0, (performance.now() - start) / 1000);
        ctx.fillStyle = "#eceef2";
        ctx.fillRect(0, 0, 1280, 720);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(60, 60, 1160, 600);
        ctx.fillStyle = "#3c3f48";
        for (let row = 0; row < 26; row++)
          ctx.fillRect(100, 100 + row * 21, 260 + ((row * 131) % 700), 7);
        const x = from + Math.min(4, Math.max(0, t)) * speed;
        ctx.fillStyle = "#ffe3d2";
        ctx.fillRect(x, secret.y, secret.width, secret.height);
        ctx.fillStyle = "#7a1f14";
        ctx.font = "bold 22px monospace";
        ctx.textBaseline = "middle";
        ctx.fillText("jane@example.com", x + 12, secret.y + secret.height / 2);
        requestAnimationFrame(draw);
      }
      // The secret starts moving when the recording starts, so recording time and drawing time agree.
      const proto = MediaRecorder.prototype;
      const record: (this: MediaRecorder, slice?: number) => void = Reflect.get(proto, "start");
      proto.start = function (this: MediaRecorder, slice?: number) {
        start = performance.now();
        record.call(this, slice);
      };
      navigator.mediaDevices.getDisplayMedia = () => {
        start = performance.now() + 1e9;
        draw();
        return Promise.resolve(canvas.captureStream(30));
      };
    },
    { secret: SECRET, from: secretX(0), speed: 180 },
  );
}

/** Standard deviation of the preview's grey levels inside a rectangle given in canvas fractions. */
async function roughness(
  page: Page,
  r: { x: number; y: number; width: number; height: number },
): Promise<number> {
  return page.getByTestId("preview").evaluate((canvas: HTMLCanvasElement, box) => {
    const copy = document.createElement("canvas");
    copy.width = canvas.width;
    copy.height = canvas.height;
    const ctx = copy.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    ctx.drawImage(canvas, 0, 0);
    const x = Math.round(box.x * canvas.width);
    const y = Math.round(box.y * canvas.height);
    const w = Math.max(1, Math.round(box.width * canvas.width));
    const h = Math.max(1, Math.round(box.height * canvas.height));
    const d = ctx.getImageData(x, y, w, h).data;
    let sum = 0;
    let sum2 = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      const v = 0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0);
      sum += v;
      sum2 += v * v;
    }
    return Math.sqrt(Math.max(0, sum2 / n - (sum / n) ** 2));
  }, r);
}

/** Moves the playhead and waits until the preview shows that moment (a busy machine seeks slowly). */
async function seek(page: Page, seconds: number): Promise<void> {
  await page.getByRole("slider", { name: "Position" }).fill(String(seconds));
  await page.getByTestId("screen-video").evaluate(
    (video: HTMLVideoElement, t) =>
      new Promise<void>((resolve) => {
        const settled = () => !video.seeking && Math.abs(video.currentTime - t) < 0.05;
        const done = () => {
          // The preview redraws on the next animation frame after the seek; give it two.
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              resolve();
            });
          });
        };
        if (settled()) {
          done();
          return;
        }
        const check = () => {
          if (!settled()) return;
          video.removeEventListener("seeked", check);
          video.removeEventListener("timeupdate", check);
          done();
        };
        video.addEventListener("seeked", check);
        video.addEventListener("timeupdate", check);
      }),
    seconds,
  );
}

test.describe("smart blur", () => {
  test.use({ reducedMotion: "reduce" });
  test.skip(({ isMobile }) => isMobile, "screen capture needs a computer");
  test.setTimeout(120_000);

  test("a blur region follows a moving box and covers it in the preview", async ({
    page,
    baseURL,
  }) => {
    const errors = trackErrors(page);
    const network = blockExternalRequests(page, baseURL ?? "");
    await fakeDesktopWithSecret(page);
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
    await page.waitForTimeout(5500);
    await page.getByRole("button", { name: "Stop and save" }).click();
    await expect(page).toHaveURL(/\/projects\/[\w-]+$/);

    // A region at 1 s, over the middle of the frame (its default box: x .35, y .4, .3 × .2).
    await seek(page, 1);
    await page
      .getByRole("toolbar", { name: "Edit" })
      .getByRole("button", { name: "Add blur" })
      .click();
    const box = page.getByTestId("blur-box");
    await expect(box).toBeVisible();
    const preview = page.getByTestId("preview");
    const canvasBox = await preview.boundingBox();
    const first = await box.boundingBox();
    if (!canvasBox || !first) throw new Error("no layout");
    // Where the recording sits in the canvas, from the default box (fractions of the canvas).
    const win = {
      width: first.width / 0.3 / canvasBox.width,
      height: first.height / 0.2 / canvasBox.height,
      x: 0,
      y: 0,
    };
    win.x = (first.x - canvasBox.x) / canvasBox.width - 0.35 * win.width;
    win.y = (first.y - canvasBox.y) / canvasBox.height - 0.4 * win.height;
    const onCanvas = (t: number) => ({
      x: win.x + (secretX(t) / 1280) * win.width,
      y: win.y + (SECRET.y / 720) * win.height,
      width: (SECRET.width / 1280) * win.width,
      height: (SECRET.height / 720) * win.height,
    });
    const toScreen = (f: { x: number; y: number }) => ({
      x: canvasBox.x + f.x * canvasBox.width,
      y: canvasBox.y + f.y * canvasBox.height,
    });

    // Drag the box onto the secret, then size it to the secret (a little larger).
    const target = onCanvas(1);
    const from = { x: first.x + first.width / 2, y: first.y + first.height / 2 };
    const to = toScreen({ x: target.x + target.width / 2, y: target.y + target.height / 2 });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
    const handle = page.getByTestId("blur-resize");
    const placed = await box.boundingBox();
    const grip = await handle.boundingBox();
    if (!placed || !grip) throw new Error("no layout");
    const want = {
      w: target.width * canvasBox.width * 1.15,
      h: target.height * canvasBox.height * 1.3,
    };
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      grip.x + grip.width / 2 + (want.w - placed.width),
      grip.y + grip.height / 2 + (want.h - placed.height),
      { steps: 8 },
    );
    await page.mouse.up();
    // Re-centre after the resize (it grows from the top left).
    const sized = await box.boundingBox();
    if (!sized) throw new Error("no layout");
    await page.mouse.move(sized.x + sized.width / 2, sized.y + sized.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();

    // Before tracking, the secret at 3 s has moved out of the still box: its text shows.
    await seek(page, 3);
    const exposed = await roughness(page, onCanvas(3));
    expect(exposed).toBeGreaterThan(25);

    await page.getByRole("button", { name: "Follow content" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: /follows its content for \d+ frames/ }),
    ).toBeVisible({ timeout: 60_000 });
    await expect(
      page.getByRole("button", { name: /^Blur 1, Blur, follows its content/ }),
    ).toBeVisible();

    // After tracking, the box is on the secret at every moment, and its text is gone.
    for (const t of [2, 3, 3.8]) {
      await seek(page, t);
      const b = await box.boundingBox();
      if (!b) throw new Error("no box");
      const expected = toScreen({
        x: onCanvas(t).x + onCanvas(t).width / 2,
        y: onCanvas(t).y + onCanvas(t).height / 2,
      });
      expect(Math.abs(b.x + b.width / 2 - expected.x)).toBeLessThan(canvasBox.width * 0.02);
      expect(Math.abs(b.y + b.height / 2 - expected.y)).toBeLessThan(canvasBox.height * 0.03);
    }
    await seek(page, 3);
    const covered = await roughness(page, onCanvas(3));
    expect(covered).toBeLessThan(exposed / 2);

    // Pixelate is a choice; the controls pass axe with a region selected.
    await page
      .getByRole("group", { name: "Effect" })
      .getByRole("button", { name: "Pixelate" })
      .click();
    await expect(page.getByRole("button", { name: /^Blur 1, Pixelate/ })).toBeVisible();
    await expectAccessible(page);

    errors.check();
    network.check();
  });
});
