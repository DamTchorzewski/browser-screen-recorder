import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { blockExternalRequests, expectAccessible, recordClip, trackErrors } from "./helpers";

const TEAM_LOOK = {
  $schema: "https://framecraft.damreboot.pl/schemas/preset-v1.json",
  format: "framecraft-preset",
  version: 1,
  name: "Team look",
  description: "Our launch videos.",
  style: {
    aspect: "9:16",
    background: { kind: "solid", color: "#203040" },
    padding: 30,
    radius: 10,
    shadow: { size: 20, opacity: 0.3 },
    camera: { visible: false, position: "top-left", shape: "square", size: 200 },
    cursor: { smooth: true, size: 1.5, clicks: false, hideIdle: true },
  },
  export: { format: "webm", resolution: 720, fps: 24, quality: "high", preferAv1: false },
};

test.describe("presets", () => {
  test.use({ reducedMotion: "reduce" });

  test("a preset file is imported, listed, downloaded unchanged and deleted", async ({
    page,
    baseURL,
  }) => {
    const errors = trackErrors(page);
    const network = blockExternalRequests(page, baseURL ?? "");
    await page.goto("/presets");
    await expect(page.getByRole("heading", { name: "Built in" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "YouTube" })).toBeVisible();

    const file = page.getByTestId("preset-file");
    await file.setInputFiles({
      name: "broken.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({ ...TEAM_LOOK, style: { ...TEAM_LOOK.style, padding: -4 } }),
      ),
    });
    await expect(page.getByRole("alert")).toContainText("style.padding");

    await file.setInputFiles({
      name: "team.framecraft.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(TEAM_LOOK)),
    });
    await expect(page.getByRole("status")).toContainText("Imported “Team look”");
    const yours = page.getByRole("region", { name: "Yours" });
    await expect(yours.getByRole("heading", { name: "Team look" })).toBeVisible();
    await expect(yours.getByText("WEBM 720p24")).toBeVisible();

    const download = page.waitForEvent("download");
    await yours.getByRole("button", { name: "Download Team look as JSON" }).click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe("team-look.framecraft.json");
    const path = await saved.path();
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual(TEAM_LOOK);

    await expectAccessible(page);
    await yours.getByRole("button", { name: "Delete Team look" }).click();
    await expect(page.getByRole("region", { name: "Yours" })).toHaveCount(0);

    errors.check();
    network.check();
  });

  test("a preset applied in the editor sets the look and the export", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    test.skip(isMobile, "screen capture needs a computer");
    const errors = trackErrors(page);
    const network = blockExternalRequests(page, baseURL ?? "");
    await recordClip(page, { seconds: 1, camera: false });

    const library = page.getByRole("complementary", { name: "Library" });
    await library.getByRole("button", { name: "Apply the Shorts preset" }).click();
    const look = page.getByRole("complementary", { name: "Creative Canvas Controls" });
    await expect(look.getByRole("button", { name: /^9:16/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Save the look as an own preset: it joins the library and the gallery.
    await library.getByRole("button", { name: "Save this look" }).click();
    await page.getByLabel("Preset name").fill("Tall demo");
    await page.getByRole("button", { name: "Save preset" }).click();
    await expect(library.getByRole("button", { name: "Apply the Tall demo preset" })).toBeVisible();

    // The Export dialog took the preset's settings.
    await page.getByRole("button", { name: /^Export( Studio Cut)?$/ }).click();
    const exporter = page.getByRole("dialog", { name: "Export" });
    await expect(exporter.getByRole("button", { name: "High" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(exporter.getByText(/1080 × 1920/)).toBeVisible();
    await page.keyboard.press("Escape");

    await page.goto("/presets");
    await expect(
      page.getByRole("region", { name: "Yours" }).getByRole("heading", { name: "Tall demo" }),
    ).toBeVisible();
    errors.check();
    network.check();
  });
});
