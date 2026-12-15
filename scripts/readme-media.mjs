// Makes the README images from the real app: docs/images/hero.gif and screenshot-{light,dark}.png.
//   pnpm build && pnpm preview        (in another terminal: the production build on port 4181)
//   pnpm readme:media                 needs ffmpeg on the PATH for the GIF
//
// The screen being "recorded" is a canvas desktop drawn in the page (a form with a cursor that moves, clicks and
// types, like the e2e fixtures), so the shots show the whole path, record → Auto-zoom → play, with nothing real
// on the screen. Chromium's fake devices stand in for the camera and the microphone.

import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:4181";
const OUT = "docs/images";
const VIEW = { width: 1280, height: 800 };

/** The demo desktop: a sign-up form; the cursor fills it in and presses Save. Runs in the page. */
function fakeDesktop() {
  const W = 1920;
  const H = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const stops = [
    { t: 0, x: 1500, y: 860 },
    { t: 1.2, x: 760, y: 470 },
    { t: 1.6, x: 760, y: 470, click: true },
    { t: 3.4, x: 760, y: 470 },
    { t: 4.4, x: 1100, y: 800 },
    { t: 4.8, x: 1100, y: 800, click: true },
    { t: 12, x: 1100, y: 800 },
  ];
  const typed = "Ada Lovelace";
  let start = 0;
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
  function cursorAt(t) {
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1];
      const b = stops[i];
      if (t > b.t) continue;
      const k = ease((t - a.t) / (b.t - a.t));
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    return stops[stops.length - 1];
  }
  function text(s, x, y, size, color, weight = 400) {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }
  function round(x, y, w, h, r, color) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function draw() {
    const t = (performance.now() - start) / 1000;
    ctx.fillStyle = "#f3f4f8";
    ctx.fillRect(0, 0, W, H);
    // the browser chrome of the "app"
    round(0, 0, W, 64, 0, "#ffffff");
    text("acme.example / settings / profile", 32, 41, 22, "#6b7280");
    round(320, 130, 1280, 820, 18, "#ffffff");
    text("Your profile", 400, 230, 48, "#111827", 700);
    text("This is how your team sees you.", 400, 285, 26, "#6b7280");
    text("Name", 400, 400, 24, "#374151", 600);
    // The field takes focus at the click: a strong ring, so the click shows in the pixels.
    if (t > 1.6) round(394, 419, 732, 92, 16, "#4f46e5");
    round(400, 425, 720, 80, 12, t > 1.6 ? "#eef2ff" : "#f9fafb");
    const shown = t < 1.8 ? "" : typed.slice(0, Math.floor((t - 1.8) / 0.12));
    text(shown, 428, 478, 30, "#111827");
    if (t > 1.6 && t < 4.4 && Math.floor(t * 2) % 2 === 0)
      round(432 + ctx.measureText(shown).width, 448, 3, 36, 1, "#4f46e5");
    text("E-mail", 400, 580, 24, "#374151", 600);
    round(400, 605, 720, 80, 12, "#f9fafb");
    text("ada@example.com", 428, 658, 30, "#111827");
    const saved = t > 4.8;
    round(980, 760, 240, 76, 14, saved ? "#16a34a" : "#4f46e5");
    text(saved ? "Saved" : "Save", saved ? 1052 : 1066, 808, 28, "#ffffff", 600);
    const c = cursorAt(t);
    ctx.save();
    ctx.translate(Math.round(c.x), Math.round(c.y));
    ctx.beginPath();
    const arrow = [
      [0, 0],
      [0, 17],
      [4, 13],
      [7, 20],
      [10, 19],
      [7, 12],
      [12, 12],
    ];
    arrow.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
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
    start = performance.now();
    draw();
    return Promise.resolve(canvas.captureStream(30));
  };
}

const videoDir = mkdtempSync(path.join(tmpdir(), "framecraft-media-"));
const browser = await chromium.launch({
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});
const context = await browser.newContext({
  viewport: VIEW,
  colorScheme: "dark",
  reducedMotion: "no-preference",
  serviceWorkers: "block",
  permissions: ["camera", "microphone"],
  recordVideo: { dir: videoDir, size: VIEW },
});
const page = await context.newPage();
await page.addInitScript(fakeDesktop);
const t0 = Date.now();
const mark = () => (Date.now() - t0) / 1000;

await page.goto(`${BASE}/record`);
for (const name of ["Camera bubble", "3-second countdown", "Microphone", "Sound from the screen"]) {
  const toggle = page.getByRole("switch", { name });
  if ((await toggle.getAttribute("aria-checked")) === "true") await toggle.click();
}
await page.waitForTimeout(600);
const heroStart = mark();
await page.getByRole("button", { name: "Choose what to share" }).click();
await page.waitForTimeout(6500);
await page.getByRole("button", { name: "Stop and save" }).click();
await page.waitForURL(/\/projects\/[\w-]+$/);
await page.waitForTimeout(700);
await page
  .getByRole("toolbar", { name: "Edit" })
  .getByRole("button", { name: "Auto-zoom" })
  .click();
const status = page.getByRole("status").filter({ hasText: /zoom|cursor|clicks/ });
await status.waitFor({ timeout: 60_000 });
await page.waitForFunction(() => !document.body.innerText.includes("Finding the cursor"), null, {
  timeout: 60_000,
});
console.log("Auto-zoom:", await status.first().textContent());
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Play", exact: true }).click();
await page.waitForTimeout(5200);
const heroEnd = mark();
const projectUrl = page.url();

// Still shots of the editor in both themes, paused on a zoomed frame.
for (const scheme of ["dark", "light"]) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.evaluate((s) => localStorage.setItem("framecraft:theme", JSON.stringify(s)), scheme);
  await page.goto(projectUrl);
  await page.getByRole("toolbar", { name: "Edit" }).waitFor();
  // Play into the first zoom, where the cursor fills in the form, and stop there.
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForTimeout(2600);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/screenshot-${scheme}.png` });
}
await context.close();
await browser.close();

const video = readdirSync(videoDir).find((f) => f.endsWith(".webm"));
if (!video) throw new Error("no video was recorded");
const palette = path.join(videoDir, "palette.png");
const ff = (args) => {
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
const trim = ["-ss", String(heroStart), "-t", String(Math.min(15, heroEnd - heroStart))];
const filters = "fps=12,scale=860:-1:flags=lanczos";
ff([
  ...trim,
  "-i",
  path.join(videoDir, video),
  "-vf",
  `${filters},palettegen=stats_mode=diff`,
  palette,
]);
ff([
  ...trim,
  "-i",
  path.join(videoDir, video),
  "-i",
  palette,
  "-lavfi",
  `${filters}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
  `${OUT}/hero.gif`,
]);
rmSync(videoDir, { recursive: true, force: true });
const mb = statSync(`${OUT}/hero.gif`).size / 1e6;
console.log(
  `hero.gif ${mb.toFixed(2)} MB, ${(heroEnd - heroStart).toFixed(1)} s; screenshots written`,
);
if (mb > 8) process.exit(1);
