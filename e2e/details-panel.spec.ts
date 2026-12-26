// Spec: docs/dev/app/SCREENS.md
import { expect, test } from "@playwright/test";
import { createSlideshowWithMusic, editsStored, GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { clickTrackWav } from "./support/media";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { clickSwitch } from "./support/switch";

test.use(GERMAN_BROWSER);

const TRACK_BPM = 120;
const ENERGY_SWITCH = "Folgt der Energie der Musik";

test("E2E-083 the slideshow's details show music, mood and look up front; fine settings fold and stay as left after a reload", async ({
  page,
}) => {
  const musicTile = page.getByRole("button", { name: /^Musik/ });
  const moodTile = page.getByRole("button", { name: /^Stimmung/ });
  const lookTile = page.getByRole("button", { name: /^Look/ });
  const fineSettings = page.getByRole("button", { name: "Weitere Einstellungen" });
  const transitionsRow = page.getByRole("button", { name: /^Übergänge/ });
  const portraitRow = page.getByRole("button", { name: /^Hochformatbilder/ });
  const chaptersSwitch = page.getByRole("switch", { name: "Reisekapitel" });
  const sheet = page.getByRole("dialog", { name: "Stimmung" });
  const sheetSwitch = sheet.getByRole("switch", { name: ENERGY_SWITCH });

  await openApp(page);
  await createSlideshowWithMusic(page, clickTrackWav("Takt.wav", 20, TRACK_BPM));

  // The three tiles are up front, never folded.
  await expect(musicTile).toBeVisible();
  await expect(moodTile).toBeVisible();
  await expect(lookTile).toBeVisible();

  // Fine settings starts folded.
  await expect(fineSettings).toHaveAttribute("aria-expanded", "false");
  await expect(portraitRow).toBeHidden();

  // The energy switch lives only in the Mood sheet.
  await moodTile.click();
  await expect(sheetSwitch).not.toBeChecked();
  await clickSwitch(sheetSwitch);
  await expect(sheetSwitch).toBeChecked();
  await editsStored(page);
  await sheet.getByRole("button", { name: "Fertig" }).click();
  await expect(sheet).toBeHidden();

  // A positive signal (the tile's phrase) before the negatives.
  await expect(moodTile).toContainText("Langsam, sanft");
  await expect(moodTile).not.toContainText("folgt der Energie");
  await expect(page.getByRole("switch", { name: ENERGY_SWITCH })).toBeHidden();

  // Opened, Fine settings shows its rows.
  await fineSettings.click();
  await expect(fineSettings).toHaveAttribute("aria-expanded", "true");
  await expect(portraitRow).toBeVisible();
  await expect(chaptersSwitch).toBeVisible();
  await expect(transitionsRow).toHaveCount(0);
  for (const [width, height] of [
    [320, 640],
    [360, 800],
    [390, 844],
    [412, 915],
    [1194, 834],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expectNoSidewaysOverflow(page, `${width}×${height} ${colorScheme}`);
    }
  }

  // The fold is remembered per device: open survives a reload.
  await page.reload();
  await expect(fineSettings).toHaveAttribute("aria-expanded", "true");
  await expect(portraitRow).toBeVisible();

  // Closed survives a reload too.
  await fineSettings.click();
  await expect(fineSettings).toHaveAttribute("aria-expanded", "false");
  await page.reload();
  await expect(fineSettings).toHaveAttribute("aria-expanded", "false");
  await expect(portraitRow).toBeHidden();
});
