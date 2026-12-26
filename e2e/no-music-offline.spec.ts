// Spec: docs/dev/app/MUSIC_EDITOR.md
import { expect, test } from "@playwright/test";
import { picturesTakenOn } from "./support/app";
import { openApp } from "./support/browser";
import { createFromFiles } from "./support/creation-steps";
import { expectNoSidewaysOverflow } from "./support/overflow";

// English matches the music editor strings this case asserts.
test.use({ locale: "en-GB" });

const SAMPLE_MUSIC_BASE_URL = "https://polandy.github.io/glissando-assets/music/";
const OFFLINE_WHY = "Glissando's songs need a connection the first time they are used.";
const USUAL_WHY = "Add one song or several";
const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1194, height: 834 },
];

test("E2E-191 offline with no song on the device, the music editor says Glissando's songs need a connection", async ({
  page,
  context,
}) => {
  // The suggested song's download fails, so the slideshow starts without music.
  await page.route(`${SAMPLE_MUSIC_BASE_URL}**`, (route) => route.abort());
  await openApp(page, "/", { ownSampleMusicRoute: true });
  await createFromFiles(page, await picturesTakenOn(page, ["2025-07-12", "2025-07-14"]), "en");
  await page.getByRole("button", { name: "Music None Add music" }).click();
  await expect(page.getByText(USUAL_WHY)).toBeVisible();

  await context.setOffline(true);

  await expect(page.getByText(OFFLINE_WHY)).toBeVisible();
  await expect(page.getByText(USUAL_WHY)).toBeHidden();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await expect(page.getByText(OFFLINE_WHY)).toBeVisible();
      await expectNoSidewaysOverflow(page, `${viewport.width} ${colorScheme}`);
    }
  }

  await context.setOffline(false);

  await expect(page.getByText(USUAL_WHY)).toBeVisible();
  await expect(page.getByText(OFFLINE_WHY)).toBeHidden();
});
