import { type Page } from "@playwright/test";
import { expectSlideshowScreen } from "./creation-steps";
import { openImmichFromLibrary, selectLibraryPhotos } from "./new-slideshow";

/** Makes a server slideshow from the fake server's photos and stays on its screen. */
export async function createServerSlideshow(page: Page): Promise<void> {
  await openImmichFromLibrary(page);
  await selectLibraryPhotos(page);
  await page.getByRole("button", { name: "3 hinzufügen" }).click();
  await expectSlideshowScreen(page);
}
