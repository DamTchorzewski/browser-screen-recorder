import { expect, test } from "@playwright/test";
import { blockExternalRequests, ROUTES, trackErrors } from "./helpers";

/**
 * Firefox and Safari (WebKit): Chromium is the full target of v1.0, the others must work with a clear word on
 * what they lack. Runs in the `firefox` and `webkit` projects and on desktop Chromium for the contrast.
 */
test.describe("other browsers", () => {
  test.skip(({ isMobile }) => isMobile, "desktop browsers");

  for (const route of ROUTES) {
    test(`${route} works without errors`, async ({ page, baseURL }) => {
      const errors = trackErrors(page);
      const network = blockExternalRequests(page, baseURL ?? "");
      await page.goto(route);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toBeVisible();
      errors.check();
      network.check();
    });
  }

  test("the record page says what this browser can and cannot do", async ({
    page,
    browserName,
  }) => {
    await page.goto("/record");
    const capabilities = page.locator("details li");
    await expect(capabilities.filter({ hasText: "Sound from the screen" })).toHaveCount(1);
    if (!(await page.getByRole("button", { name: "Choose what to share" }).count())) {
      // Playwright's builds lack a feature real browsers have (WebKit has no screen capture on Windows and Linux,
      // headless Firefox on Linux no private file storage): the page says so and names what is missing.
      // Without screen capture the page says so and offers the import instead.
      await expect(
        page
          .getByText("This browser is missing a feature recording needs.")
          .or(page.getByText("This browser cannot capture the screen")),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Import a video" })).toBeVisible();
      expect(await capabilities.filter({ hasText: /:\s*missing/ }).count()).toBeGreaterThan(0);
      return;
    }
    const screenAudio = page.getByRole("switch", { name: "Sound from the screen" });
    if (browserName === "chromium") {
      await expect(screenAudio).toBeEnabled();
      await expect(page.getByText("This browser shares no sound with the screen;")).toHaveCount(0);
    } else {
      await expect(screenAudio).toBeDisabled();
      await expect(screenAudio).toHaveAttribute("aria-checked", "false");
      await expect(page.getByText("This browser shares no sound with the screen;")).toBeVisible();
    }
  });
});
