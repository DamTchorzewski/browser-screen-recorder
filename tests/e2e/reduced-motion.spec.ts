import { expect, test } from "@playwright/test";
import { ROUTES } from "./helpers";

test.use({ reducedMotion: "reduce" });

for (const route of ROUTES) {
  test(`${route} runs no animation with reduced motion`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("h1")).toBeVisible();
    const running = await page.evaluate(() =>
      document
        .getAnimations()
        .filter(
          (a) => a.playState === "running" && Number(a.effect?.getTiming().duration ?? 0) > 1,
        ),
    );
    expect(running.length).toBe(0);
  });
}
