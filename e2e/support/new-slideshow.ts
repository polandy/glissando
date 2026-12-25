import { expect, type Locator, type Page } from "@playwright/test";
import { expectSlideshowScreen, openImport } from "./app";
import { LIBRARY_PAGE } from "./fake-glissando-server";
import type { TestFile } from "./media";

/** Opens "Where are the pictures?" from the library; the test engines can all pick a folder. */
export async function openSources(page: Page): Promise<Locator> {
  await openImport(page);
  const sheet = page.getByRole("dialog", { name: "Wo sind die Bilder?" });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** Chooses files, or the folder at a path, through the sheet's row named `row`. */
export async function chooseFromSource(
  page: Page,
  row: RegExp,
  chosen: TestFile[] | string,
): Promise<void> {
  const sheet = await openSources(page);
  const chooser = page.waitForEvent("filechooser");
  await sheet.getByRole("button", { name: row }).click();
  await (await chooser).setFiles(chosen);
}

export const DEVICE_ROW = /^Auf diesem Gerät/;
export const FOLDER_ROW = /^Ein Ordner auf diesem Gerät/;

/** Opens the Immich browser for a new slideshow. */
export async function openImmichFromLibrary(page: Page): Promise<void> {
  const sheet = await openSources(page);
  await sheet.getByRole("button", { name: /^In Immich/ }).click();
  await expect(page.getByRole("tab", { name: "Alle Bilder" })).toBeVisible();
}

/** Opens the pictures step, which lies under the Immich browser, before anything is chosen. */
export async function openPicturesStep(page: Page): Promise<void> {
  await openImmichFromLibrary(page);
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welche Bilder?" })).toBeVisible();
}

/** Selects the fake server's three photos in the open Immich browser. */
export async function selectLibraryPhotos(page: Page): Promise<void> {
  for (const { originalFileName } of LIBRARY_PAGE.assets.items) {
    await page.getByRole("button", { name: originalFileName, exact: true }).click();
  }
}

/** Ends the wizard without music. */
export async function finishWizard(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Weiter" }).click();
  await page.getByRole("button", { name: "Ohne Musik erstellen" }).click();
  await expectSlideshowScreen(page);
}
