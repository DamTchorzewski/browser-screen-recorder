import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Every page template of the app. */
export const ROUTES = ["/", "/record", "/presets", "/privacy", "/does-not-exist"] as const;

/** Fails the test on any console error or uncaught exception (CSP violations included). */
export function trackErrors(page: Page): { check: () => void } {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return {
    check: () => {
      expect(errors, "console errors").toEqual([]);
    },
  };
}

/** Fails the test when the page asks any host other than its own (the local-first promise). */
export function blockExternalRequests(page: Page, baseURL: string): { check: () => void } {
  const external: string[] = [];
  const origin = new URL(baseURL).origin;
  void page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(origin) || url.startsWith("data:") || url.startsWith("blob:")) {
      return route.continue();
    }
    external.push(url);
    return route.abort();
  });
  return {
    check: () => {
      expect(external, "requests to other hosts").toEqual([]);
    },
  };
}

/** Records a short clip with the fake devices and waits for its project page. Returns the project URL. */
export async function recordClip(
  page: Page,
  { seconds = 2, camera = true }: { seconds?: number; camera?: boolean } = {},
): Promise<string> {
  await page.goto("/record");
  if (camera) await page.getByRole("switch", { name: "Camera bubble" }).click();
  const countdown = page.getByRole("switch", { name: "3-second countdown" });
  if ((await countdown.getAttribute("aria-checked")) === "true") await countdown.click();
  await page.getByRole("button", { name: "Choose what to share" }).click();
  await expect(page.getByText("Recording", { exact: true })).toBeVisible();
  await page.waitForTimeout(seconds * 1000 + 200);
  await page.getByRole("button", { name: "Stop and save" }).click();
  await expect(page).toHaveURL(/\/projects\/[\w-]+$/);
  return page.url();
}

/** Fails with the list of WCAG 2.2 AA violations axe finds on the page as it is now. */
export async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    violations.map(
      (v) =>
        `${v.id}: ${v.nodes.map((n) => `${n.target.join(" ")} ${n.failureSummary ?? ""}`).join(" | ")}`,
    ),
  ).toEqual([]);
}
