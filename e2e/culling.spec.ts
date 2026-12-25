// Spec: docs/dev/library/PICTURE_IMPORT.md
import { expect, test, type Page } from "@playwright/test";
import {
  chooseFiles,
  expectSlideshowScreen,
  definitionOf,
  GERMAN_BROWSER,
  openImport,
} from "./support/app";
import { openApp } from "./support/browser";
import { pictureTakenOn, sceneTakenAt, stripedPictureTakenOn } from "./support/media";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { expectCapturedDates } from "./support/picture-dates";

test.use(GERMAN_BROWSER);

/** A slideshow tile's accessible name on the created slideshow's screen. */
const SLIDESHOW_TILE = /^Bild \d+, aufgenommen am \d{2}\.\d{2}\.\d{4}$/;

const PHONE_AND_TABLET = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 1194, height: 834 },
] as const;

/** Four pictures of which the import sets two aside: a blurrier similar shot and a blurry one. */
async function picturesWithTwoToSetAside(page: Page) {
  return [
    await stripedPictureTakenOn(page, "harbour.jpg", "2025-07-12", "#2e7d32"),
    await sceneTakenAt(page, "pier-first.jpg", "2025-07-13", "12:00:00", "#7986cb"),
    await sceneTakenAt(page, "pier-second.jpg", "2025-07-13", "12:01:30", "#1a237e"),
    await pictureTakenOn(page, "shaky.jpg", "2025-07-14", "#ffd54f"),
  ];
}

/** Creates a slideshow of `picturesWithTwoToSetAside` and waits for the notice about the two. */
async function createWithTwoSetAside(page: Page): Promise<void> {
  await openImport(page);
  await chooseFiles(
    page,
    page.getByRole("button", { name: "Bilder auswählen" }),
    await picturesWithTwoToSetAside(page),
  );
  await expect(page.getByRole("heading", { name: "Beiseitegelegt · 2" })).toBeVisible();
  await page.getByRole("button", { name: "Weiter" }).click();
  await expect(definitionOf(page, "Bilder")).toHaveText("2");
  await page.getByRole("button", { name: "Ohne Musik erstellen" }).click();
  await expectSlideshowScreen(page);
  await expect(page.getByText("2 Bilder beiseitegelegt")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test("E2E-042 the import sets aside the blurrier of two similar shots and a blurry picture, + takes one in, and the slideshow holds the kept and taken-in ones", async ({
  page,
}) => {
  await createWithTwoSetAside(page);
  await expectCapturedDates(page, ["12.07.2025", "13.07.2025"]);

  await page.getByRole("button", { name: "Ansehen", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: /^Beiseitegelegt/ });
  await expect(sheet).toHaveAccessibleName("Beiseitegelegt · 2");
  await expect(sheet.getByRole("heading", { level: 3 })).toHaveText([
    "Ähnlich · 13.07.2025 12:00–12:01 · das schärfste bleibt",
    "Unscharf",
  ]);
  await expect(sheet.getByRole("listitem")).toHaveText([
    "12:01:30 Behalten",
    "12:00:00 Ähnlich",
    "12:00:00 Unscharf",
  ]);
  await expect(
    sheet.getByRole("button", { name: "Bild vom 13.07.2025 um 12:00:00 übernehmen" }),
  ).toBeVisible();

  await sheet.getByRole("button", { name: "Bild vom 14.07.2025 um 12:00:00 übernehmen" }).click();

  await expect(sheet).toHaveAccessibleName("Beiseitegelegt · 1");
  await expect(sheet.getByRole("heading", { level: 3 })).toHaveText([
    "Ähnlich · 13.07.2025 12:00–12:01 · das schärfste bleibt",
  ]);
  await sheet.getByRole("button", { name: "Fertig" }).click();
  await expect(sheet).toBeHidden();
  await expectCapturedDates(page, ["12.07.2025", "13.07.2025", "14.07.2025"]);
});

// Spec: docs/dev/app/slideshow-editing/ADDING_PICTURES.md, Pictures set aside
test("E2E-183 after creating, the slideshow's screen offers the pictures set aside, and Alle übernehmen puts them into the slideshow", async ({
  page,
}) => {
  await createWithTwoSetAside(page);

  const slideshowTiles = page.getByRole("button", { name: SLIDESHOW_TILE });
  const notice = page.getByText("2 Bilder beiseitegelegt");
  await expect(notice).toBeVisible();
  await expect(slideshowTiles).toHaveCount(2);
  for (const { width, height } of PHONE_AND_TABLET) {
    await page.setViewportSize({ width, height });
    await expect(notice).toBeVisible();
    await expectNoSidewaysOverflow(page, `${width}x${height}`);
  }

  await page.getByRole("button", { name: "Ansehen", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Beiseitegelegt · 2" });
  await expect(sheet.getByRole("listitem")).toHaveText([
    "12:01:30 Behalten",
    "12:00:00 Ähnlich",
    "12:00:00 Unscharf",
  ]);
  for (const { width, height } of PHONE_AND_TABLET) {
    await page.setViewportSize({ width, height });
    await expect(sheet).toBeVisible();
    await expectNoSidewaysOverflow(page, `the sheet at ${width}x${height}`);
  }
  await sheet.getByRole("button", { name: "Fertig" }).click();
  await expect(sheet).toBeHidden();

  await page.getByRole("button", { name: "Alle übernehmen" }).click();

  await expect(slideshowTiles).toHaveCount(4);
  await expect(notice).toBeHidden();
  await page.reload();
  await expectSlideshowScreen(page);
  await expect(slideshowTiles).toHaveCount(4);
});
