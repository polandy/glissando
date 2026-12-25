import { expect, test, type Page } from "@playwright/test";
import {
  expectSlideshowScreen,
  chooseFiles,
  choosePictures,
  definitionOf,
  GERMAN_BROWSER,
  openImport,
  picturesTakenOn,
} from "./support/app";
import { expectCapturedDates } from "./support/picture-dates";
import { openApp } from "./support/browser";
import { holdBlobReads } from "./support/hold-blob-reads";
import { silentTrack, textFile } from "./support/media";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { player } from "./support/player";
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

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test("E2E-005 importing pictures and music creates a slideshow ordered by capture date", async ({
  page,
}) => {
  await openImport(page);
  const next = page.getByRole("button", { name: "Weiter" });
  await expect(page.getByRole("heading", { name: "Welche Bilder?" })).toBeVisible();
  await expect(next).toBeDisabled();

  const [late, early, middle] = await picturesTakenOn(page, [
    "2025-07-20",
    "2025-07-12",
    "2025-07-14",
  ]);
  if (late === undefined || early === undefined || middle === undefined) {
    throw new Error("expected three test pictures");
  }
  await choosePictures(page, [late, textFile("notes.txt"), early, middle], 3);

  await expect(page.getByText("· 12.07.2025 bis 20.07.2025")).toBeVisible();
  await expect(
    page.getByText("1 Datei konnte nicht als Bild gelesen werden und wurde übersprungen:"),
  ).toBeVisible();
  await expect(page.getByText(/notes\.txt\./)).toBeVisible();
  await expectCapturedDates(page, ["12.07.2025", "14.07.2025", "20.07.2025"]);
  await expect(next).toBeEnabled();

  await next.click();
  await expect(page.getByRole("heading", { name: "Welche Musik?" })).toBeVisible();
  // Every new slideshow starts on Calm (ADR-0050), so the pace line names it and its own 7 s.
  await expect(
    page.getByText("Stimmung Ruhig · etwa 7 s je Bild. Ändern lässt sie sich in der Diashow.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(definitionOf(page, "Bilder")).toHaveText("3");
  await expect(definitionOf(page, "je Bild")).toHaveText("7 s");
  await expect(definitionOf(page, "Gesamt")).toHaveText("0:21");

  await chooseFiles(page, page.getByRole("button", { name: "Dateien wählen" }), [
    silentTrack("Sommerwind.wav", 9),
  ]);
  await expect(page.getByText("Sommerwind.wav", { exact: true })).toBeVisible();
  await expect(page.getByText("0:09 · WAV")).toBeVisible();
  // The 9 s song is under ADR-0047's floor, so the pictures keep their pace and outlast it.
  await expect(
    page.getByText(
      "Stimmung Ruhig · etwa 7 s je Bild, passend zur Musik. Ändern lässt sie sich in der Diashow.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(definitionOf(page, "je Bild")).toHaveText("7 s");
  await expect(definitionOf(page, "Gesamt")).toHaveText("0:21");

  await page.getByRole("button", { name: "Diashow erstellen" }).click();

  await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeVisible();
  await expect(page.getByText("12.07.2025 – 20.07.2025")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Musik Sommerwind\.wav/ })).toBeVisible();
  await expectSlideshowScreen(page);
});

test.describe("Abbrechen with pictures chosen", () => {
  test.beforeEach(async ({ page }) => {
    await openImport(page);
    await choosePictures(page, await picturesTakenOn(page, ["2025-07-12", "2025-07-14"]), 2);
    await page.getByRole("button", { name: "Abbrechen" }).click();
    await expect(page.getByRole("dialog", { name: "Auswahl entfernen?" })).toBeVisible();
  });

  test("E2E-006 Weiter auswählen keeps the chosen pictures", async ({ page }) => {
    await page.getByRole("button", { name: "Weiter auswählen" }).click();

    await expect(page.getByRole("dialog", { name: "Auswahl entfernen?" })).toBeHidden();
    await expect(page.getByRole("heading", { name: "Welche Bilder?" })).toBeVisible();
    await expectCapturedDates(page, ["12.07.2025", "14.07.2025"]);
  });

  test("E2E-007 Entfernen in the discard dialog returns to start and stores nothing", async ({
    page,
  }) => {
    await page
      .getByRole("dialog", { name: "Auswahl entfernen?" })
      .getByRole("button", { name: "Entfernen" })
      .click();
    await expect(page.getByRole("heading", { name: "Bilder rein, Diashow raus." })).toBeVisible();

    await page.reload();

    await expect(page.getByRole("heading", { name: "Bilder rein, Diashow raus." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Deine Diashows" })).toBeHidden();
  });
});

test("E2E-098 the browser's back asks before dropping the chosen pictures and Weiter auswählen keeps them", async ({
  page,
}) => {
  await openImport(page);
  await choosePictures(page, await picturesTakenOn(page, ["2025-07-12", "2025-07-14"]), 2);
  const discardDialog = page.getByRole("dialog", { name: "Auswahl entfernen?" });

  await page.goBack();
  await expect(discardDialog).toBeVisible();
  await page.getByRole("button", { name: "Weiter auswählen" }).click();

  await expect(discardDialog).toBeHidden();
  await expect(page.getByRole("heading", { name: "Welche Bilder?" })).toBeVisible();
  await expectCapturedDates(page, ["12.07.2025", "14.07.2025"]);

  await page.goBack();
  await expect(discardDialog).toBeVisible();
  await page.getByRole("button", { name: "Weiter auswählen" }).click();
  await expect(discardDialog).toBeHidden();
});

test.describe("Removing chosen pictures", () => {
  test.beforeEach(async ({ page }) => {
    await openImport(page);
    await choosePictures(
      page,
      await picturesTakenOn(page, ["2025-07-12", "2025-07-13", "2025-07-14"]),
      3,
    );
  });

  test("E2E-037 a removed picture stays out of the created slideshow, and Undo puts removals back", async ({
    page,
  }) => {
    // Tile 2 (13.07.2025): removing it leaves 12.07.2025 and 14.07.2025, the latter now tile 2.
    await page.getByRole("button", { name: "Bild 2, aufgenommen am 13.07.2025" }).press("Delete");
    await expect(page.getByRole("status").filter({ hasText: "Bild entfernt" })).toContainText(
      "Bild entfernt",
    );
    await expect(page.getByText("2 Bilder", { exact: true })).toBeVisible();

    // Delete removes the focused tile itself.
    await page.getByRole("button", { name: "Bild 2, aufgenommen am 14.07.2025" }).press("Delete");
    await expect(page.getByRole("status").filter({ hasText: "2 Bilder entfernt" })).toContainText(
      "2 Bilder entfernt",
    );
    await expectCapturedDates(page, ["12.07.2025"]);
    await page
      .getByRole("status")
      .filter({ hasText: "Bilder entfernt" })
      .getByRole("button", { name: "Rückgängig" })
      .click();
    await expectCapturedDates(page, ["12.07.2025", "13.07.2025", "14.07.2025"]);

    await page.getByRole("button", { name: "Bild 1, aufgenommen am 12.07.2025" }).press("Delete");
    await page.getByRole("button", { name: "Weiter" }).click();
    await page.getByRole("button", { name: "Ohne Musik erstellen" }).click();

    await expectSlideshowScreen(page);
    await expect(page.getByText("13.07.2025 – 14.07.2025")).toBeVisible();
  });
});

// Spec: docs/dev/app/IMPORT_WIZARD.md, While the pictures still come in
test("E2E-184 Weiter works while pictures still come in; the slideshow's screen counts them in, a picture removed meanwhile stays removed, and the slideshow plays", async ({
  page,
}) => {
  const releaseImport = await createWhileImporting(page);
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
  await createWhileImporting(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of SCREEN_SIZES) {
      await page.setViewportSize(size);
      await expect(page.getByRole("button", { name: "Stoppen", exact: true })).toBeVisible();
      await expectNoSidewaysOverflow(page, `${colorScheme} ${size.width}x${size.height}`);
    }
  }
});

/** Creates a slideshow of two pictures while two more are held. Returns the release of those. */
async function createWhileImporting(page: Page): Promise<() => Promise<void>> {
  const pictures = await picturesTakenOn(page, [
    "2025-07-13",
    "2025-07-14",
    "2025-07-12",
    "2025-07-15",
  ]);
  await openImport(page);
  await choosePictures(page, pictures.slice(0, 2), 2);
  const releaseImport = await holdBlobReads(page);
  await page.getByRole("button", { name: "Bilder hinzufügen" }).click();
  await chooseFiles(
    page,
    page.getByRole("menuitem", { name: "Bilder und Videos" }),
    pictures.slice(2),
  );
  await expect(page.getByText("Import läuft · 2 von 4 fertig")).toBeVisible();

  await page.getByRole("button", { name: "Weiter" }).click();
  await page.getByRole("button", { name: "Ohne Musik erstellen" }).click();
  await expectSlideshowScreen(page);
  await expect(page.getByText("Deine Bilder kommen herein · 2 von 4")).toBeVisible();
  return releaseImport;
}
