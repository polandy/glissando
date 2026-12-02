// Spec: docs/dev/app/SCREENS.md
import { expect, test, type Page } from "@playwright/test";
import {
  choosePictures,
  createSlideshow,
  editPicture,
  GERMAN_BROWSER,
  openImport,
  picturesTakenOn,
} from "./support/app";
import { openApp } from "./support/browser";

test.use(GERMAN_BROWSER);

test("E2E-008 a created slideshow stays in the library after a reload", async ({ page }) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeVisible();
  await page.getByRole("button", { name: "Zurück" }).click();

  await expect(page.getByRole("heading", { name: "Deine Diashows" })).toBeVisible();
  await page.getByRole("button", { name: /^Juli 2025/ }).click();

  await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Bild 1, aufgenommen am 12.07.2025" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Bild 2, aufgenommen am 14.07.2025" })).toBeVisible();
});

test("E2E-097 the Bibliothek crumb takes the picture editor back to the library", async ({
  page,
}) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await editPicture(page, "Bild 1, aufgenommen am 12.07.2025");

  await page.getByRole("button", { name: "Bibliothek" }).click();

  await expect(page.getByRole("heading", { name: "Deine Diashows" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeHidden();
});

test("E2E-109 a second slideshow from the same month gets its day range as a title", async ({
  page,
}) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"]);
  await page.getByRole("button", { name: "Bibliothek" }).click();

  await openImport(page);
  await choosePictures(page, await picturesTakenOn(page, ["2025-07-20", "2025-07-22"]), 2);
  await page.getByRole("button", { name: "Weiter" }).click();
  await page.getByRole("button", { name: "Ohne Musik erstellen" }).click();

  await expect(page.getByRole("heading", { name: "20.–22. Juli 2025" })).toBeVisible();
  await page.getByRole("button", { name: "Bibliothek" }).click();
  const range = page.getByRole("button", { name: /^20\.–22\. Juli 2025/ });
  await expect(range).toContainText(/Erstellt am \d{1,2}\. /);
});

async function openCardMenu(page: Page, title: string): Promise<void> {
  await page.getByRole("button", { name: `Aktionen für „${title}“` }).click();
}

test("E2E-161 a card's menu renames the slideshow without opening it", async ({ page }) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await page.getByRole("button", { name: "Bibliothek" }).click();

  await openCardMenu(page, "Juli 2025");
  await page.getByRole("menuitem", { name: "Umbenennen" }).click();
  await page.getByRole("textbox", { name: "Titel" }).fill("Lissabon");
  await page.getByRole("button", { name: "Umbenennen" }).click();

  await expect(page.getByRole("button", { name: /^Lissabon/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Deine Diashows" })).toBeVisible();
});

test("E2E-162 a card's menu duplicates the slideshow next to the original", async ({ page }) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await page.getByRole("button", { name: "Bibliothek" }).click();

  await openCardMenu(page, "Juli 2025");
  await page.getByRole("menuitem", { name: "Duplizieren" }).click();

  await expect(page.getByText("Dupliziert als „Juli 2025 Kopie“")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Juli 2025 Kopie/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Juli 2025\s(?!Kopie)/ })).toBeVisible();
});

test("E2E-163 a card's menu deletes the slideshow, and Rückgängig brings it back", async ({
  page,
}) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await page.getByRole("button", { name: "Bibliothek" }).click();

  await openCardMenu(page, "Juli 2025");
  await page.getByRole("menuitem", { name: "Löschen" }).click();

  await expect(page.getByText("Diashow gelöscht")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Juli 2025/ })).toBeHidden();
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.getByRole("button", { name: /^Juli 2025/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /^Juli 2025/ })).toBeVisible();
});
