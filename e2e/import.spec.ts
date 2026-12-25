// Spec: docs/dev/app/IMPORT_WIZARD.md
import { expect, test } from "@playwright/test";
import {
  choosePictures,
  createSlideshowFromFiles,
  editsStored,
  expectSlideshowScreen,
  GERMAN_BROWSER,
  picturesTakenOn,
} from "./support/app";
import { expectImportNoted } from "./support/import-claims";
import { expectCapturedDates } from "./support/picture-dates";
import { openApp } from "./support/browser";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { player } from "./support/player";
import { createWhileImporting } from "./support/running-import";
import { tile } from "./support/strip";

/** Phones, the narrowest and a tablet in landscape. */
const SCREEN_SIZES = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1194, height: 834 },
] as const;

test.use(GERMAN_BROWSER);

/** In the order they are chosen; the pictures after the first two are held. */
const FOUR_DAYS = ["2025-07-13", "2025-07-14", "2025-07-12", "2025-07-15"] as const;
const STORED_FIRST = 2;

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test("E2E-005 choosing pictures creates a slideshow ordered by capture date", async ({ page }) => {
  await createSlideshowFromFiles(
    page,
    await picturesTakenOn(page, ["2025-07-20", "2025-07-12", "2025-07-14"]),
  );

  await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeVisible();
  await expect(page.getByText("12.07.2025 – 20.07.2025")).toBeVisible();
  await expectCapturedDates(page, ["12.07.2025", "14.07.2025", "20.07.2025"]);
});

// Spec: docs/dev/app/IMPORT_WIZARD.md, While the pictures still come in
test("E2E-037 while pictures still come in, Undo brings a removed picture back, and one removed again stays out of the slideshow", async ({
  page,
}) => {
  const pictures = await picturesTakenOn(page, [
    "2025-07-12",
    "2025-07-13",
    "2025-07-14",
    "2025-07-15",
  ]);
  const releaseImport = await createWhileImporting(page, pictures, 3);
  await expectCapturedDates(page, ["12.07.2025", "13.07.2025", "14.07.2025"]);

  await tile(page, 2, "13.07.2025").press("Delete");
  const removedToast = page.getByRole("status").filter({ hasText: "Bild entfernt" });
  await expect(removedToast).toBeVisible();
  await expectCapturedDates(page, ["12.07.2025", "14.07.2025"]);
  await removedToast.getByRole("button", { name: "Rückgängig" }).click();
  await expectCapturedDates(page, ["12.07.2025", "13.07.2025", "14.07.2025"]);

  await tile(page, 1, "12.07.2025").press("Delete");
  await expectCapturedDates(page, ["13.07.2025", "14.07.2025"]);

  await releaseImport();
  await expect(page.getByText("Diashow fertig · 3 Bilder")).toBeVisible();
  await expectCapturedDates(page, ["13.07.2025", "14.07.2025", "15.07.2025"]);
  await editsStored(page);

  await page.reload();
  await expectSlideshowScreen(page);
  await expectCapturedDates(page, ["13.07.2025", "14.07.2025", "15.07.2025"]);
});

// Spec: docs/dev/app/IMPORT_WIZARD.md, While the pictures still come in
test("E2E-184 a slideshow opens while its pictures still come in; its screen counts them in, a picture removed meanwhile stays removed, and the slideshow plays", async ({
  page,
}) => {
  const releaseImport = await createWhileImporting(
    page,
    await picturesTakenOn(page, FOUR_DAYS),
    STORED_FIRST,
  );
  await expect(page.getByRole("button", { name: "Abspielen", exact: true })).toContainText("ca.");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await tile(page, 2, "14.07.2025").press("Delete");
  await expect(tile(page, 2, "14.07.2025")).toHaveCount(0);

  await releaseImport();
  await expect(page.getByText("Diashow fertig · 3 Bilder")).toBeVisible();
  await expect(page.getByText(/Deine Bilder kommen herein/)).toHaveCount(0);
  await expect(tile(page, 1, "12.07.2025")).toBeVisible();
  await expect(tile(page, 2, "13.07.2025")).toBeVisible();
  await expect(tile(page, 3, "15.07.2025")).toBeVisible();

  await page.reload();
  await expect(tile(page, 3, "15.07.2025")).toBeVisible();
  await expect(tile(page, 4, "15.07.2025")).toHaveCount(0);
  await page.getByRole("button", { name: "Abspielen", exact: true }).click();
  await expect(player(page, "Juli 2025").getByText("1 / 3", { exact: true })).toBeVisible();
});

// Spec: docs/dev/app/IMPORT_WIZARD.md, While the pictures still come in (Banner)
test("E2E-185 the notice of a running import fits every screen size, in light and dark", async ({
  page,
}) => {
  await createWhileImporting(page, await picturesTakenOn(page, FOUR_DAYS), STORED_FIRST);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of SCREEN_SIZES) {
      await page.setViewportSize(size);
      await expect(page.getByRole("button", { name: "Stoppen", exact: true })).toBeVisible();
      await expectNoSidewaysOverflow(page, `${colorScheme} ${size.width}x${size.height}`);
    }
  }
});

// Spec: docs/dev/library/ABANDONED_IMPORTS.md, An import that was cut off
test("E2E-194 a reload while pictures come in leaves a notice with the missing count, and choosing the files again completes the slideshow", async ({
  page,
}) => {
  const pictures = await picturesTakenOn(page, FOUR_DAYS);
  await createWhileImporting(page, pictures, STORED_FIRST);
  await expectImportNoted(page, { expectedCount: FOUR_DAYS.length, arrivedCount: STORED_FIRST });

  await page.reload();

  const notice = page.getByRole("status").filter({ hasText: "2 Bilder sind nicht angekommen." });
  const chooseAgain = notice.getByRole("button", { name: "Noch einmal auswählen", exact: true });
  await expect(chooseAgain).toBeVisible();
  await expectCapturedDates(page, ["13.07.2025", "14.07.2025"]);
  const original = page.viewportSize();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of SCREEN_SIZES) {
      await page.setViewportSize(size);
      await expect(chooseAgain).toBeVisible();
      await expectNoSidewaysOverflow(page, `${colorScheme} ${size.width}x${size.height}`);
    }
  }
  if (original !== null) await page.setViewportSize(original);

  await chooseAgain.click();
  await choosePictures(page, pictures, FOUR_DAYS.length - STORED_FIRST);
  await page.getByRole("button", { name: "2 hinzufügen", exact: true }).click();

  await expect(page.getByRole("status").filter({ hasText: "2 Bilder hinzugefügt" })).toBeVisible();
  await expect(tile(page, 1, "12.07.2025", { isNew: true })).toBeVisible();
  await expect(tile(page, 2, "13.07.2025")).toBeVisible();
  await expect(tile(page, 3, "14.07.2025")).toBeVisible();
  await expect(tile(page, 4, "15.07.2025", { isNew: true })).toBeVisible();
  await expect(notice).toHaveCount(0);

  await page.reload();
  await expect(tile(page, 4, "15.07.2025")).toBeVisible();
  await expect(notice).toHaveCount(0);
});
