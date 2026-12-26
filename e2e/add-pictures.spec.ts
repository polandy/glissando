// Spec: docs/dev/app/slideshow-editing/ADDING_PICTURES.md
import { expect, test } from "@playwright/test";
import {
  choosePictures,
  createSlideshow,
  createSlideshowFromFiles,
  definitionOf,
  GERMAN_BROWSER,
  picturesTakenOn,
} from "./support/app";
import { openApp } from "./support/browser";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { tile } from "./support/strip";
import { pictureTakenOn } from "./support/media";
import { stripHead, pictureList } from "./support/strip-head";

test.use(GERMAN_BROWSER);

/** A strip tile's accessible name, matching any tile whether or not it carries the "new" badge. */
const ANY_TILE = /^Bild \d+, aufgenommen am \d{2}\.\d{2}\.\d{4}(, neu)?$/;

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test("E2E-032 adding pictures skips a duplicate and sorts the new ones in by capture date, with undo", async ({
  page,
}) => {
  const originals = await picturesTakenOn(page, ["2025-07-12", "2025-07-14", "2025-07-20"]);
  const reimportedOriginal = originals[1];
  if (reimportedOriginal === undefined) {
    throw new Error("expected three test pictures");
  }

  await createSlideshowFromFiles(page, originals);

  await page.getByRole("button", { name: "Bilder hinzufügen" }).click();
  await expect(page.getByRole("heading", { name: "Bilder hinzufügen" })).toBeVisible();

  const between = await pictureTakenOn(page, "picture-between.jpg", "2025-07-13", "#4db6ac");
  const after = await pictureTakenOn(page, "picture-after.jpg", "2025-07-25", "#ffd54f");
  await choosePictures(page, [between, after, reimportedOriginal], 2);

  const duplicateNotice = page.getByRole("status").filter({ hasText: "picture-2.jpg" });
  await expect(duplicateNotice).toContainText(
    "1 Bild ist schon in der Diashow und wird übersprungen:",
  );
  await expect(duplicateNotice).toContainText("picture-2.jpg");
  await expect(
    duplicateNotice.getByRole("button", { name: "Trotzdem hinzufügen", exact: true }),
  ).toBeVisible();

  await expect(definitionOf(page, "Bilder")).toHaveText("3 → 5");
  const addButton = page.getByRole("button", { name: "2 hinzufügen", exact: true });
  await expect(addButton).toBeEnabled();

  await addButton.click();

  const addedToast = page.getByRole("status").filter({ hasText: "hinzugefügt" });
  await expect(addedToast).toContainText("2 Bilder hinzugefügt");
  await expect(page.getByRole("button", { name: ANY_TILE })).toHaveCount(5);
  await expect(tile(page, 1, "12.07.2025")).toBeVisible();
  await expect(tile(page, 2, "13.07.2025", { isNew: true })).toBeVisible();
  await expect(tile(page, 3, "14.07.2025")).toBeVisible();
  await expect(tile(page, 4, "20.07.2025")).toBeVisible();
  await expect(tile(page, 5, "25.07.2025", { isNew: true })).toBeVisible();

  await addedToast.getByRole("button", { name: "Rückgängig", exact: true }).click();

  await expect(tile(page, 1, "12.07.2025")).toBeVisible();
  await expect(tile(page, 2, "14.07.2025")).toBeVisible();
  await expect(tile(page, 3, "20.07.2025")).toBeVisible();
  await expect(page.getByRole("button", { name: ANY_TILE })).toHaveCount(3);
});

test("E2E-036 adding to a slideshow in its own order sorts the new pictures in by capture date, or puts them at the end", async ({
  page,
}) => {
  await createSlideshow(page, ["2025-07-12", "2025-07-14", "2025-07-20"], 2);
  const selectionBar = page.getByRole("toolbar", { name: "Auswahl" });
  await tile(page, 3, "20.07.2025").click();
  await selectionBar.getByRole("button", { name: "Früher" }).click();
  await selectionBar.getByRole("button", { name: "Früher" }).click();
  await selectionBar.getByRole("button", { name: "Fertig" }).click();
  await expect(page.getByText("Deine Reihenfolge")).toBeVisible();
  await expect(tile(page, 1, "20.07.2025")).toBeVisible();

  await page.getByRole("button", { name: "Bilder hinzufügen" }).click();
  const between = await pictureTakenOn(page, "picture-13th.jpg", "2025-07-13", "#4db6ac");
  const later = await pictureTakenOn(page, "picture-21st.jpg", "2025-07-21", "#ffd54f");
  await choosePictures(page, [between, later], 2);

  const where = page.getByRole("radiogroup", { name: "Wohin sie kommen" });
  await expect(where.getByRole("radio", { name: "Nach Aufnahmedatum" })).toBeChecked();
  const spots = page.getByRole("listitem").filter({ hasText: /^\d+ hinter Bild \d+$/ });
  await expect(spots).toHaveText(["1 hinter Bild 1", "1 hinter Bild 2"]);

  await where.getByRole("radio", { name: "Ans Ende" }).click();
  await expect(spots).toHaveText(["2 hinter Bild 3"]);
  await where.getByRole("radio", { name: "Nach Aufnahmedatum" }).click();
  await expect(spots).toHaveText(["1 hinter Bild 1", "1 hinter Bild 2"]);

  await page.getByRole("button", { name: "2 hinzufügen", exact: true }).click();

  await expect(page.getByRole("status").filter({ hasText: "hinzugefügt" })).toContainText(
    "2 Bilder hinzugefügt",
  );
  await expect(page.getByText("Deine Reihenfolge")).toBeVisible();
  await expect(tile(page, 1, "20.07.2025")).toBeVisible();
  await expect(tile(page, 2, "21.07.2025", { isNew: true })).toBeVisible();
  await expect(tile(page, 3, "12.07.2025")).toBeVisible();
  await expect(tile(page, 4, "13.07.2025", { isNew: true })).toBeVisible();
  await expect(tile(page, 5, "14.07.2025")).toBeVisible();
});

test("E2E-069 the strip has no add tile; the header's Add media opens the add sheet", async ({
  page,
}) => {
  await createSlideshow(page, ["2025-07-12", "2025-07-14"]);
  const header = stripHead(page).getByRole("button", { name: "Bilder hinzufügen" });
  await expect(header).toBeVisible();
  await expect(
    pictureList(page).getByRole("listitem").filter({ hasText: "Hinzufügen" }),
  ).toHaveCount(0);

  await header.click();

  await expect(page.getByRole("heading", { name: "Bilder hinzufügen" })).toBeVisible();
});

test("E2E-200 the add screen fits a phone and a tablet without sideways scrolling, light and dark", async ({
  page,
}) => {
  await createSlideshow(page, ["2025-07-12"]);
  await page.getByRole("button", { name: "Bilder hinzufügen" }).click();
  const heading = page.getByRole("heading", { name: "Bilder hinzufügen" });
  const added = await pictureTakenOn(page, "picture-added.jpg", "2025-07-13", "#4db6ac");
  await choosePictures(page, [added], 1);
  await expect(page.getByRole("button", { name: "1 hinzufügen", exact: true })).toBeEnabled();
  await expect(stripHead(page).getByRole("button", { name: "Auswählen" })).toBeVisible();
  await expect(stripHead(page).getByRole("button", { name: "Mischen" })).toHaveCount(0);

  for (const [width, height] of [
    [320, 640],
    [360, 800],
    [390, 844],
    [412, 915],
    [1194, 834],
  ] as const) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme });
      await expect(heading).toBeVisible();
      await expectNoSidewaysOverflow(page, `${width}x${height} ${colorScheme}`);
    }
  }
});
