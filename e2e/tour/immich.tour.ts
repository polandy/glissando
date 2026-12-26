import { expect, test } from "@playwright/test";
import { GERMAN_BROWSER } from "../support/app";
import { openApp } from "../support/browser";
import { fakeImmich } from "../support/fake-immich";
import { pictureTakenOn } from "../support/media";
import { openImmichFromLibrary } from "../support/new-slideshow";
import { tourShot } from "./tour-kit";

test.use(GERMAN_BROWSER);

test("tour: the Immich browser by day, by album and with a selection", async ({ page }) => {
  let jpeg: Uint8Array | null = null;
  await fakeImmich(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the tour made one");
    return jpeg;
  });
  await openApp(page);
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2001-01-01", "#4db6ac")).buffer;
  await openImmichFromLibrary(page);
  await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
  await tourShot(page, "immich", "days");

  await page.getByRole("button", { name: "Tag wählen" }).first().click();
  await expect(page.getByRole("button", { name: /hinzufügen$/ })).toBeVisible();
  await tourShot(page, "immich", "selection");

  await page.getByRole("tab", { name: "Alben" }).click();
  await expect(page.getByRole("tab", { name: "Alben" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Ganzes Album wählen" }).first()).toBeVisible();
  await tourShot(page, "immich", "albums");
});
