// Raw screenshots for the README showcase from the real app: desktop at 1440x900 scale 2, phone at 390x844 scale 3,
// dark theme, into .scratch/readme-shots. Then `pnpm readme:showcase` frames them (scripts/readme-showcase.mjs).
//   pnpm build && pnpm preview        (in another terminal: the production build on port 4181)
//   pnpm readme:shots
//
// The screen being "recorded" is a canvas desktop drawn in the page (a form with a cursor that moves, clicks and
// types, like the e2e fixtures), so nothing real is on the screen. Chromium's fake devices stand in for the camera.

import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:4181";
const OUT = ".scratch/readme-shots";
mkdirSync(OUT, { recursive: true });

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

const browser = await chromium.launch({
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  colorScheme: "dark",
  serviceWorkers: "block",
  permissions: ["camera", "microphone"],
});
const page = await context.newPage();
await page.addInitScript(fakeDesktop);
const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png` });

await page.goto(`${BASE}/record`);
await page.getByRole("button", { name: "Choose what to share" }).waitFor();
// The level check shows the live microphone meter in the top bar, as in the concept.
await page.getByRole("button", { name: "Check the level" }).click();
await page.waitForTimeout(1500);
await shot("desk-record");
await page.getByRole("button", { name: "Stop the check" }).click();
// The camera bubble and the microphone stay on: the bubble with its ring and the waveform, as in the concept.
for (const name of ["3-second countdown", "Sound from the screen"]) {
  const toggle = page.getByRole("switch", { name });
  if ((await toggle.getAttribute("aria-checked")) === "true") await toggle.click();
}
for (const name of ["Camera bubble", "Microphone"]) {
  const toggle = page.getByRole("switch", { name });
  if ((await toggle.getAttribute("aria-checked")) !== "true") await toggle.click();
}
await page.getByRole("button", { name: "Choose what to share" }).click();
await page.waitForTimeout(6500);
await page.getByRole("button", { name: "Stop and save" }).click();
await page.waitForURL(/\/projects\/[\w-]+$/);
await page.waitForTimeout(700);
await page
  .getByRole("toolbar", { name: "Edit" })
  .getByRole("button", { name: "Auto-zoom" })
  .click();
await page.waitForFunction(() => !document.body.innerText.includes("Finding the cursor"), null, {
  timeout: 60_000,
});
await page.waitForTimeout(800);
const projectUrl = page.url();
await page.getByRole("button", { name: "Play", exact: true }).click();
await page.waitForTimeout(2600);
await page.getByRole("button", { name: "Pause", exact: true }).click();
// A split at the playhead (the diamond on the clip) and a blur region that follows the content: the Smart Redact
// card on the stage lists it.
// Before the first zoom, so the whole canvas and the camera bubble show.
await page.getByRole("slider", { name: "Position" }).fill("0.3");
await page.waitForTimeout(600);
const tools = page.getByRole("toolbar", { name: "Edit" });
await tools.getByRole("button", { name: "Split" }).click();
await tools.getByRole("button", { name: "Add blur" }).click();
await page.getByRole("button", { name: "Follow content" }).click();
await page.waitForFunction(() => !document.body.innerText.includes("Following the content"), null, {
  timeout: 60_000,
});
await page.keyboard.press("Escape");
await page.waitForTimeout(1500);
await shot("desk-editor");
await page.goto(`${BASE}/`);
await page.waitForTimeout(1200);
await shot("desk-projects");
await page.goto(`${BASE}/presets`);
await page.waitForTimeout(1200);
await shot("desk-presets");
await page.goto(projectUrl);
await page.getByRole("toolbar", { name: "Edit" }).waitFor();
await page.waitForTimeout(1200);
await page.getByRole("button", { name: "Export" }).first().click();
await page.waitForTimeout(1200);
await shot("desk-export");
await context.close();

const phone = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  colorScheme: "dark",
  serviceWorkers: "block",
});
const mp = await phone.newPage();
await mp.addInitScript(fakeDesktop);
// A phone cannot capture its screen in a browser: the demo desktop is recorded in the page (as the phone's own
// screen recorder would) and imported, then edited in the phone studio.
await mp.goto(`${BASE}/`);
const clip = await mp.evaluate(async () => {
  const stream = await navigator.mediaDevices.getDisplayMedia();
  const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp9" });
  const chunks = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);
  recorder.start(500);
  await new Promise((r) => setTimeout(r, 6500));
  await new Promise((r) => {
    recorder.onstop = r;
    recorder.stop();
  });
  const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  return btoa(text);
});
await mp.getByTestId("import-file").setInputFiles({
  name: "Profile walkthrough.webm",
  mimeType: "video/webm",
  buffer: Buffer.from(clip, "base64"),
});
await mp.waitForURL(/\/projects\/[\w-]+$/);
const tabs = mp.getByRole("navigation", { name: "Studio tools" });
await tabs.getByRole("button", { name: "Zoom" }).click();
await mp.getByRole("button", { name: "Add a zoom at the playhead" }).click();
await mp.keyboard.press("Escape");
await mp.getByRole("button", { name: "Forward 5 seconds" }).click();
await mp.getByRole("button", { name: "Back 5 seconds" }).click();
await mp.waitForTimeout(1500);
await mp.screenshot({ path: `${OUT}/mob-studio.png` });
for (const [tab, name] of [
  ["Canvas", "mob-canvas"],
  ["Zoom", "mob-zoom"],
]) {
  await tabs.getByRole("button", { name: tab }).click();
  // Watermark redact puts a region on the stage: the Smart Redact card shows it above the sheet.
  if (tab === "Zoom") await mp.getByRole("switch", { name: "Watermark redact" }).click();
  await mp.waitForTimeout(900);
  await mp.screenshot({ path: `${OUT}/${name}.png` });
  await tabs.getByRole("button", { name: tab }).click();
}
await mp.goto(`${BASE}/presets`);
await mp.waitForTimeout(1200);
await mp.screenshot({ path: `${OUT}/mob-presets.png` });
await browser.close();
console.log("shots written to", OUT);
