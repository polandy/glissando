import { expect, type Page } from "@playwright/test";
import { chooseFiles, choosePictures, expectSlideshowScreen, openImport } from "./creation-steps";
import { holdBlobReads } from "./hold-blob-reads";
import type { TestFile } from "./media";

/**
 * Creates a slideshow of the first `storedFirst` of `files` while the rest are held. Ends on the
 * slideshow's screen and returns the release of the held ones.
 */
export async function createWhileImporting(
  page: Page,
  files: readonly TestFile[],
  storedFirst: number,
): Promise<() => Promise<void>> {
  const progress = `${storedFirst} von ${files.length}`;
  await openImport(page);
  await choosePictures(page, files.slice(0, storedFirst), storedFirst);
  const releaseImport = await holdBlobReads(page);
  await page.getByRole("button", { name: "Bilder hinzufügen" }).click();
  await chooseFiles(
    page,
    page.getByRole("menuitem", { name: "Bilder und Videos" }),
    files.slice(storedFirst),
  );
  await expect(page.getByText(`Import läuft · ${progress} fertig`)).toBeVisible();

  await page.getByRole("button", { name: "Weiter" }).click();
  await page.getByRole("button", { name: "Ohne Musik erstellen" }).click();
  await expectSlideshowScreen(page);
  await expect(page.getByText(`Deine Bilder kommen herein · ${progress}`)).toBeVisible();
  return releaseImport;
}
