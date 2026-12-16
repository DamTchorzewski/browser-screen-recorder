import { defineConfig, devices } from "@playwright/test";

const PORT = 4181;
/** Chromium flags that replace the camera, microphone and screen picker with fakes (no prompt, no device). */
const FAKE_MEDIA = [
  "--use-fake-device-for-media-stream",
  "--use-fake-ui-for-media-stream",
  "--auto-select-desktop-capture-source=Entire screen",
  "--enable-features=SharedArrayBuffer",
];

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    launchOptions: { args: FAKE_MEDIA },
    permissions: ["camera", "microphone"],
    // The service worker is tested on its own (pwa.spec.ts); elsewhere it would only add its "ready offline"
    // note on top of the page and serve cached builds between runs.
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testIgnore: "browsers.spec.ts" },
    // Firefox and Safari: the pages and the honest capability notes (browsers.spec.ts); no fake media there.
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"], launchOptions: {}, permissions: [] },
      testMatch: "browsers.spec.ts",
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"], launchOptions: {}, permissions: [] },
      testMatch: "browsers.spec.ts",
    },
  ],
  webServer: {
    command: `pnpm build && pnpm preview`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
