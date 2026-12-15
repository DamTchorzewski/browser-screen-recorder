import { expect, test } from "@playwright/test";
import { expectAccessible, trackErrors } from "./helpers";

test.use({ serviceWorkers: "allow" });

test.describe("installable and offline", () => {
  test("the manifest names the app and its icons", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.status()).toBe(200);
    const manifest = (await res.json()) as {
      name: string;
      display: string;
      start_url: string;
      icons: { src: string; sizes: string; purpose?: string }[];
    };
    expect(manifest.name).toBe("FrameCraft");
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/");
    expect(manifest.icons.map((i) => i.sizes)).toEqual(
      expect.arrayContaining(["192x192", "512x512"]),
    );
    expect(manifest.icons.some((i) => i.purpose === "maskable")).toBe(true);
    for (const icon of manifest.icons) expect((await request.get(icon.src)).status()).toBe(200);
  });

  test("after one visit the app opens and records offline", async ({ page, context, isMobile }) => {
    const errors = trackErrors(page);
    await page.goto("/");
    await expect(page.getByText("FrameCraft is ready to work offline.")).toBeVisible({
      timeout: 20_000,
    });
    await expectAccessible(page);
    // The note goes away by itself.
    await expect(page.getByText("FrameCraft is ready to work offline.")).toBeHidden({
      timeout: 10_000,
    });

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("h1")).toBeVisible();
    // A deep link is answered by the worker's app shell, and the record page loads its code offline.
    await page.goto("/record");
    await expect(page.locator("h1")).toBeVisible();
    if (!isMobile) {
      await expect(page.getByRole("button", { name: "Choose what to share" })).toBeEnabled();
    }
    await page.goto("/presets");
    await expect(page.locator("h1")).toBeVisible();
    await context.setOffline(false);
    // Going offline logs failed requests of the browser itself (not of the app); only uncaught errors count.
    errors.check();
  });
});
