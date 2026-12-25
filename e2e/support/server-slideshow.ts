import { type Page } from "@playwright/test";
import { finishWizard, openPicturesStep, selectLibraryPhotos } from "./new-slideshow";

/** Makes a server slideshow and stays on its screen. */
export async function createServerSlideshow(page: Page): Promise<void> {
  await openPicturesStep(page);
  await page.getByRole("button", { name: /^Glissando-Server/ }).click();
  await page.getByRole("button", { name: "Immich öffnen" }).click();
  await selectLibraryPhotos(page);
  await page.getByRole("button", { name: "3 hinzufügen" }).click();
  await finishWizard(page);
}
