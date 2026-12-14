import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { blockExternalRequests, trackErrors } from "./helpers";

async function expectAccessible(page: Page): Promise<void> {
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

test.describe("recording", () => {
  test.use({ reducedMotion: "reduce" });
  test.skip(({ isMobile }) => isMobile, "screen capture needs a computer");

  test("records 5 s of screen, camera and microphone and reopens it after a reload", async ({
    page,
    baseURL,
  }) => {
    const errors = trackErrors(page);
    const network = blockExternalRequests(page, baseURL ?? "");
    await page.goto("/record");

    await page.getByRole("switch", { name: "Camera bubble" }).click();
    await expect(page.getByRole("switch", { name: "Camera bubble" })).toBeChecked();
    await page.getByRole("switch", { name: "3-second countdown" }).click();
    await page.getByRole("button", { name: "Choose what to share" }).click();

    await expect(page.getByText("Recording", { exact: true })).toBeVisible();
    await page.waitForTimeout(5_200);
    await page.getByRole("button", { name: "Stop and save" }).click();

    await expect(page).toHaveURL(/\/projects\/[\w-]+$/);
    const projectUrl = page.url();
    await page.reload();
    await expect(page.getByLabel("Project name")).toHaveValue(/^Recording, /);
    await expect(page.getByText(/with sound/)).toBeVisible();

    await expectAccessible(page);
    await page.emulateMedia({ colorScheme: "dark" });
    await expectAccessible(page);

    const video = page.getByTestId("screen-video");
    await expect(page.getByTestId("preview")).toBeVisible();
    await page.getByRole("button", { name: "Play" }).click();
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 10_000 })
      .toBeGreaterThan(1);

    await page.goto("/");
    const row = page.getByRole("listitem").filter({ hasText: "Recording, " });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(/0:0[5-6]/);
    await expectAccessible(page);

    await page.getByRole("button", { name: /^Delete Recording, / }).click();
    await page.getByRole("button", { name: "Delete project" }).click();
    await expect(page.getByRole("heading", { name: "Nothing recorded yet" })).toBeVisible();
    await page.goto(projectUrl);
    await expect(page.getByRole("heading", { name: "This project is not here" })).toBeVisible();

    errors.check();
    network.check();
  });
});
