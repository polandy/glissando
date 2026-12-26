// Spec: docs/dev/app/WHATSNEW_SCREEN.md
import { expect, test, type Page } from "@playwright/test";
import { createSlideshow, GERMAN_BROWSER } from "./support/app";
import { serveAppAs, type Release } from "./support/app-version";
import { openApp } from "./support/browser";
import { fakeGlissandoServer } from "./support/fake-glissando-server";
import { pictureTakenOn } from "./support/media";
import { expectNoSidewaysOverflow } from "./support/overflow";

test.use(GERMAN_BROWSER);

const RELEASES: readonly Release[] = [
  ["9.0.5", ["Fünf eins", "Fünf zwei", "Fünf drei", "Fünf vier"]],
  ["9.0.4", ["Vier"]],
  ["9.0.3", []],
  ["9.0.2", ["Zwei"]],
  ["9.0.1", ["Eins"]],
];
const SCREEN_SIZES = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 744, height: 1133 },
  { width: 1194, height: 834 },
];

const library = (page: Page) => page.getByRole("heading", { name: "Deine Diashows" });
const notice = (page: Page) => page.getByRole("region", { name: /^Das ist neu/ });
const settings = (page: Page) => page.getByRole("dialog", { name: "Einstellungen" });

/** First use of `version`, with one slideshow made, back in the library. */
async function firstUseOf(page: Page, version: string): Promise<void> {
  await serveAppAs(page, version, RELEASES);
  await openApp(page);
  await createSlideshow(page, ["2025-07-12"]);
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await expect(library(page)).toBeVisible();
}

/** The next start of the app, now in `version`. */
async function startAs(page: Page, version: string): Promise<void> {
  await serveAppAs(page, version, RELEASES);
  await page.reload();
  await expect(library(page)).toBeVisible();
}

/** Tells the running version by the settings, then closes them. */
async function expectRunning(page: Page, version: string): Promise<void> {
  await page.getByRole("button", { name: "Einstellungen" }).click();
  await expect(settings(page).getByText(`Glissando ${version}`, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(settings(page)).toBeHidden();
}

async function expectFits(page: Page): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of SCREEN_SIZES) {
      await page.setViewportSize(size);
      await expectNoSidewaysOverflow(page, `${colorScheme} ${size.width}x${size.height}`);
    }
  }
}

test("E2E-209 first use shows no news; after an update the library shows them once, until Got it", async ({
  page,
}) => {
  await firstUseOf(page, "9.0.4");
  await expectRunning(page, "9.0.4");
  await expect(library(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);

  await startAs(page, "9.0.5");
  await expect(notice(page)).toContainText("Glissando 9.0.5");
  await expect(notice(page).getByRole("listitem")).toHaveText([
    /^Fünf eins/,
    /^Fünf zwei/,
    /^Fünf drei/,
  ]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Drawn but not closed: it is still news on the next start.
  await startAs(page, "9.0.5");
  await notice(page).getByRole("button", { name: "Verstanden" }).click();
  await expect(library(page)).toBeFocused();
  await expect(notice(page)).toHaveCount(0);

  await startAs(page, "9.0.5");
  await expect(notice(page)).toHaveCount(0);
});

test("E2E-210 after skipped versions the news name the three newest first, fit every screen size and close with Escape", async ({
  page,
}) => {
  await firstUseOf(page, "9.0.0");
  await startAs(page, "9.0.5");

  await expect(notice(page).getByRole("heading", { level: 2 })).toHaveText(
    "Das ist neu seit 9.0.0",
  );
  await expect(notice(page).getByRole("heading", { level: 3 })).toHaveText([
    "Glissando 9.0.5",
    "Glissando 9.0.4",
    "Glissando 9.0.2",
  ]);
  await expectFits(page);

  await page.keyboard.press("Escape");
  await expect(library(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  await startAs(page, "9.0.5");
  await expect(notice(page)).toHaveCount(0);
});

test("E2E-211 after a rollback nothing shows, and nothing twice after the update again", async ({
  page,
}) => {
  await firstUseOf(page, "9.0.5");

  await startAs(page, "9.0.4");
  await expectRunning(page, "9.0.4");
  await expect(library(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);

  await startAs(page, "9.0.5");
  await expectRunning(page, "9.0.5");
  await expect(library(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
});

test("E2E-212 the full list opens from the news and, after that, behind the version in the settings", async ({
  page,
}) => {
  await firstUseOf(page, "9.0.0");
  await startAs(page, "9.0.5");

  await notice(page).getByRole("button", { name: "Alle 7 ansehen" }).click();
  const list = page.getByRole("dialog", { name: "Das ist neu" });
  await expect(list.getByRole("listitem")).toHaveCount(7);
  await expect(list.getByText("Frühere Versionen")).toBeVisible();
  await expectFits(page);
  await page.keyboard.press("Escape");
  await expect(library(page)).toBeFocused();
  await expect(notice(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Einstellungen" }).click();
  await settings(page)
    .getByRole("region", { name: "Version" })
    .getByRole("button", { name: "Das ist neu" })
    .click();
  await expect(list.getByRole("listitem")).toHaveCount(7);
  await expect(list.getByText("Diese Version")).toBeVisible();
  await expectFits(page);
  await list.getByRole("button", { name: "Zurück" }).click();
  await expect(settings(page).getByRole("button", { name: "Das ist neu" })).toBeFocused();
  await expectFits(page);
});

test("E2E-213 a running picture frame hides the news and keeps Escape; they wait on the library", async ({
  page,
}) => {
  const photo = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;
  await fakeGlissandoServer(page, () => photo);
  await serveAppAs(page, "9.0.4", RELEASES);
  await openApp(page);
  const setUp = page.getByRole("button", { name: "Einrichten", exact: true });
  await expect(setUp).toBeVisible();
  await serveAppAs(page, "9.0.5", RELEASES);
  await page.reload();
  await expect(notice(page)).toBeVisible();

  await setUp.click();
  await page.getByRole("button", { name: /Landscapes Lab/ }).click();
  await page.getByRole("button", { name: "Rahmen starten" }).click();
  const frame = page.getByRole("application", { name: "Bilderrahmen" });
  await expect(frame).toHaveAttribute("aria-busy", "false");
  await expect(page.getByText("Glissando 9.0.5")).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(frame).toHaveCount(0);
  await expect(notice(page)).toBeVisible();
});
