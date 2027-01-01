// Spec: docs/dev/app/INSTALLING_AND_OFFLINE.md, docs/dev/app/slideshow-editing/TITLE_SLIDES.md
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createSlideshow, editsStored, GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";

test.use(GERMAN_BROWSER);

function openingTile(page: Page): Locator {
  return page.getByRole("button", { name: "Titelbild", exact: true });
}

test("E2E-156 a refused persistent storage shows no dialog after the first slideshow, only the status line with a way to keep it safe", async ({
  page,
}) => {
  await openApp(page);
  // Registered after openApp's own script, so this refusal wins on the reload.
  await page.addInitScript(() => {
    StorageManager.prototype.persisted = () => Promise.resolve(false);
    StorageManager.prototype.persist = () => Promise.resolve(false);
  });
  await page.reload();
  await createSlideshow(page, ["2025-07-12", "2025-07-14"]);
  await page.getByRole("button", { name: "Zurück" }).first().click();

  const keepSafe = page.getByRole("button", { name: "So bleibt sie sicher" });
  await expect(keepSafe).toBeVisible();
  await expect(
    page.getByText("Offline · auf diesem Gerät, aber nicht dauerhaft gespeichert"),
  ).toBeVisible();

  await keepSafe.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Der Browser kann sie löschen, wenn der Speicher knapp wird.");
  await expect(dialog).toContainText(".glissando-Datei");
  await dialog.getByRole("button", { name: "Verstanden" }).click();
  await expect(dialog).toBeHidden();
});

test("E2E-157 Esc on a new title slide discards it, and the slideshow stays as long as it was", async ({
  page,
}) => {
  const dialog = page.getByRole("dialog");
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14", "2025-07-20"]);

  await openingTile(page).click();
  await expect(dialog.getByRole("button", { name: "Titelbild hinzufügen" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await editsStored(page);
  await expect(openingTile(page)).toHaveClass(/empty/);

  await page.reload();
  await expect(openingTile(page)).toHaveClass(/empty/);
});

test("E2E-158 Add title slide stores the draft", async ({ page }) => {
  const dialog = page.getByRole("dialog");
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14", "2025-07-20"]);

  await openingTile(page).click();
  await dialog.getByRole("textbox", { name: "Titel", exact: true }).fill("Herbstfest");
  await dialog.getByRole("button", { name: "Titelbild hinzufügen" }).click();
  await expect(dialog).toBeHidden();
  await editsStored(page);
  await expect(openingTile(page)).not.toHaveClass(/empty/);

  await page.reload();
  await expect(openingTile(page)).not.toHaveClass(/empty/);
});
