import { expect, test, type Page } from "@playwright/test";
import { exportAs, probe } from "./export-helpers";
import { blockExternalRequests, expectAccessible, recordClip, trackErrors } from "./helpers";

/** The edited length the timeline shows after the slash, in seconds. */
async function editedSeconds(page: Page): Promise<number> {
  const text = await page.getByText(/^\d:\d\d\.\d \/ \d:\d\d\.\d$/).textContent();
  const [m = "0", s = "0"] = (text?.split("/")[1] ?? "").trim().split(":");
  return Number(m) * 60 + Number(s);
}

test.describe("timeline editing", () => {
  test.use({ reducedMotion: "reduce" });
  test.skip(({ isMobile }) => isMobile, "screen capture needs a computer");
  test.setTimeout(120_000);

  test("splits, cuts, speeds up and zooms, with undo and redo, and exports the cut", async ({
    page,
    baseURL,
  }) => {
    const errors = trackErrors(page);
    const network = blockExternalRequests(page, baseURL ?? "");
    await recordClip(page, { seconds: 4, camera: false });
    const full = await editedSeconds(page);

    const position = page.getByRole("slider", { name: "Position" });
    const toolbar = page.getByRole("toolbar", { name: "Edit" });
    await position.fill("1");
    await toolbar.getByRole("button", { name: "Split" }).click();
    await expect(page.getByRole("button", { name: /^Segment 2, / })).toBeVisible();
    // Two segments that touch: their trim handles meet and must still be large enough targets.
    await expectAccessible(page);

    // Cut out the first second.
    await page.getByRole("button", { name: /^Segment 1, / }).click();
    await page
      .getByRole("group", { name: "Selection" })
      .getByRole("button", { name: "Cut out" })
      .click();
    await expect(page.getByRole("button", { name: /^Segment 2, / })).toHaveCount(0);
    await expect.poll(() => editedSeconds(page)).toBeCloseTo(full - 1, 0);

    await toolbar.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("button", { name: /^Segment 2, / })).toBeVisible();
    await toolbar.getByRole("button", { name: "Redo" }).click();
    await expect(page.getByRole("button", { name: /^Segment 2, / })).toHaveCount(0);

    // Play what is left at double speed.
    await page.getByRole("button", { name: /^Segment 1, / }).click();
    await page
      .getByRole("group", { name: "Selection" })
      .getByRole("group", { name: "Speed" })
      .getByRole("button", { name: "2×" })
      .click();
    await expect(page.getByRole("button", { name: /^Segment 1, .*, 2×$/ })).toBeVisible();
    const expected = (full - 1) / 2;
    await expect.poll(() => editedSeconds(page)).toBeCloseTo(expected, 0);

    // A zoom, aimed from the stage with the keyboard.
    await position.fill("2");
    await toolbar.getByRole("button", { name: "Add zoom" }).click();
    const aim = page.getByTestId("zoom-aim");
    await expect(aim).toBeVisible();
    await aim.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Escape");
    await expect(aim).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Zoom 1, 2×/ })).toBeVisible();

    // The editing controls pass axe in both themes, with a zoom selected.
    await page.getByRole("button", { name: /^Zoom 1, 2×/ }).click();
    for (const theme of ["Light", "Dark"]) {
      await page.getByRole("button", { name: "Menu" }).click();
      await page.getByRole("menuitemradio", { name: theme }).click();
      await expectAccessible(page);
    }

    const mp4 = await exportAs(page, { format: "MP4", size: "720p", fps: "30" });
    const m = await probe(mp4.path);
    expect(Math.abs(m.duration - expected)).toBeLessThan(0.2);
    expect(Math.abs(m.frames - expected * 30)).toBeLessThanOrEqual(3);
    expect(m.audioCodec).not.toBeNull();

    // The cut is saved with the project.
    await page.waitForTimeout(500);
    await page.reload();
    await expect(page.getByRole("button", { name: /^Segment 1, .*, 2×$/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Zoom 1, 2×/ })).toBeVisible();

    errors.check();
    network.check();
  });
});
