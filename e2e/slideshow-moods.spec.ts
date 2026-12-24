import { expect, test } from "@playwright/test";
import { createSlideshowWithMusic, editsStored, GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { clickTrackWav } from "./support/media";
import { expectNoSidewaysOverflow } from "./support/overflow";

test.use(GERMAN_BROWSER);

const TRACK_BPM = 120;

test("E2E-079 picking Calm says its picture times, transitions and motion in one sentence, and leaving it by another transition keeps an undo", async ({
  page,
}) => {
  const calmRow = page.getByRole("button", { name: /^Stimmung Ruhig/ });
  const transitionsRow = page.getByRole("button", {
    name: "Übergänge Überblenden, lang nach Stimmung",
  });
  const sheet = page.getByRole("dialog", { name: "Stimmung" });
  const customTile = sheet.getByRole("radio", { name: "Keine Stimmung" });
  const calmTile = sheet.getByRole("radio", { name: "Ruhig" });
  const sentence = sheet.getByRole("status");
  // 20 s of music for three pictures: Calm's 8 s and the fill's share both come to 6.7 s.
  const beat = "Die Wechsel fallen auf den Beat der Musik.";
  const calmSentence = `Jedes Bild bleibt etwa 6,7 s. Weiche Überblendungen, sanfte Bewegung. ${beat}`;

  await openApp(page);
  await createSlideshowWithMusic(page, clickTrackWav("Takt.wav", 20, TRACK_BPM));
  // A new slideshow starts on Calm (ADR-0050).
  await expect(calmRow).toBeVisible();
  // The Transitions row lives behind the Fine settings fold (ADR-0048).
  await page.getByRole("button", { name: "Weitere Einstellungen" }).click();

  await calmRow.click();
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("radio")).toHaveCount(3);
  await expect(calmTile).toHaveAttribute("aria-checked", "true");
  // The live preview plays at once; the beat sentence comes once the tempo is found.
  await expect(sheet.getByTestId("mood-preview-stage")).toBeVisible();
  await expect(sentence).toHaveText(calmSentence);
  for (const [width, height] of [
    [360, 800],
    [390, 844],
    [1194, 834],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expectNoSidewaysOverflow(page, `${width}×${height}`);
  }

  await customTile.click();
  await expect(customTile).toHaveAttribute("aria-checked", "true");
  await expect(sentence).toHaveText(
    `Die Bilder teilen sich die Musik gleichmäßig, je etwa 6,7 s. Zwischen den Bildern: Überblenden. Bewegung: Automatisch. ${beat}`,
  );

  await calmTile.click();
  await expect(calmTile).toHaveAttribute("aria-checked", "true");
  await expect(sentence).toHaveText(calmSentence);
  await sheet.getByRole("button", { name: "Fertig" }).click();
  await expect(sheet).toBeHidden();

  await expect(calmRow).toBeVisible();
  await expect(transitionsRow).toBeVisible();

  await transitionsRow.click();
  const transitionsSheet = page.getByRole("dialog", { name: "Übergänge der Diashow" });
  const pushTile = transitionsSheet.getByRole("radio", { name: "Schieben" });
  await expect(transitionsSheet).toBeVisible();
  await pushTile.click();
  await expect(pushTile).toHaveAttribute("aria-checked", "true");
  await transitionsSheet.getByRole("button", { name: "Fertig" }).click();
  await expect(transitionsSheet).toBeHidden();

  const toast = page.getByRole("status").filter({ hasText: "Keine Stimmung ist an" });
  await expect(toast).toBeVisible();
  await toast.getByRole("button", { name: "Rückgängig" }).click();
  await expect(calmRow).toBeVisible();
  await editsStored(page);

  await page.reload();
  await expect(calmRow).toBeVisible();
});
