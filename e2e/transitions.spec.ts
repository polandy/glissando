import { expect, test } from "@playwright/test";
import {
  chooseCustomMood,
  createSlideshow,
  editPicture,
  editsStored,
  GERMAN_BROWSER,
  leaveEditor,
} from "./support/app";
import { openApp } from "./support/browser";

test.use(GERMAN_BROWSER);

test("E2E-025 the slideshow's transition is chosen in the Mood sheet, stored, followed by the picture editor and goes back to automatic with undo", async ({
  page,
}) => {
  const moodRow = page.getByRole("button", { name: /^Stimmung / });
  const sheet = page.getByRole("dialog", { name: "Stimmung" });
  const fold = sheet.getByRole("button", { name: /^Übergänge und Bewegung/ });
  const reset = sheet.getByRole("button", { name: "Zurück auf Automatisch" });
  const push = sheet.getByRole("radio", { name: "Schieben", exact: true });
  const crossfade = sheet.getByRole("radio", { name: "Überblenden", exact: true });
  const timingSection = page.locator('section[aria-labelledby="timing-label"]');
  const openFold = async () => {
    await moodRow.click();
    await fold.click();
    // The opened fold scrolls itself into view; a tap before that lands beside its chip.
    await expect(reset).toBeInViewport({ ratio: 0.9 });
  };
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14", "2025-07-20"]);
  // New slideshows open on Calm (ADR-0050); this case needs the slideshow's own transition.
  await chooseCustomMood(page);

  await openFold();
  await expect(crossfade).toBeChecked();
  await push.click();
  await expect(push).toBeChecked();
  await expect(fold).toContainText("Schieben");
  await editsStored(page);
  await sheet.getByRole("button", { name: "Fertig" }).click();
  await expect(sheet).toBeHidden();

  await page.reload();
  await openFold();
  await expect(push).toBeChecked();
  await sheet.getByRole("button", { name: "Fertig" }).click();

  await editPicture(page, "Bild 1, aufgenommen am 12.07.2025");
  await expect(timingSection.getByText("Automatisch", { exact: true })).toBeVisible();
  await expect(timingSection.getByRole("radio", { name: /Schieben/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(timingSection).toContainText("Automatisch gilt der Übergang der Diashow: Schieben.");
  await leaveEditor(page);

  await openFold();
  await reset.click();
  await expect(crossfade).toBeChecked();
  await sheet
    .getByRole("status")
    .filter({ hasText: "Deine Einstellungen stehen wieder auf Automatisch" })
    .getByRole("button", { name: "Rückgängig" })
    .click();
  await expect(push).toBeChecked();
  await sheet.getByRole("button", { name: "Fertig" }).click();

  await page.getByRole("button", { name: "Weitere Einstellungen" }).click();
  await expect(page.getByRole("button", { name: /^Hochformatbilder/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Übergänge/ })).toHaveCount(0);
});
