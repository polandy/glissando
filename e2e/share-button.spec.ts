// Spec: docs/dev/share_link/IN_THE_APP.md
import { expect, test } from "@playwright/test";
import { GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { fakeGlissandoServer } from "./support/fake-glissando-server";
import { pictureTakenOn } from "./support/media";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { openShare } from "./support/share";
import { createServerSlideshow } from "./support/server-slideshow";
import { openServerSlideshow } from "./support/tv";

test.use(GERMAN_BROWSER);

const NEEDS_SERVER = "Braucht eine Verbindung zu deinem Glissando-Server.";

const VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 1194, height: 834 },
];

const ROWS = [
  { row: /^Link schicken/, sheet: "Link schicken" },
  { row: /^Video schicken/, sheet: "Video schicken" },
  { row: /^Als Webseite speichern/, sheet: "Als Webseite speichern" },
  { row: /^Ganze Diashow speichern/, sheet: "Ganze Diashow speichern" },
] as const;

test("E2E-089 the Share button's chooser opens each row's own sheet, Zurück returns to the chooser, and its Glissando file sheet saves the file", async ({
  page,
}) => {
  let jpeg: Uint8Array | null = null;
  await fakeGlissandoServer(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  await openApp(page);
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;
  await createServerSlideshow(page);

  const chooser = await openShare(page);
  await expect(chooser.getByRole("region", { name: "Jemandem schicken" })).toBeVisible();
  await expect(chooser.getByRole("region", { name: "Zusammen ansehen" })).toBeVisible();
  await expect(chooser.getByRole("region", { name: "Behalten oder umziehen" })).toBeVisible();
  const phoneAndTablet = page.viewportSize();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await expect(chooser.getByRole("button", { name: /^Link schicken/ })).toBeVisible();
      await expectNoSidewaysOverflow(page, `${colorScheme} ${String(viewport.width)} px`);
    }
  }
  if (phoneAndTablet !== null) await page.setViewportSize(phoneAndTablet);
  for (const { row, sheet } of ROWS) {
    await chooser.getByRole("button", { name: row }).click();
    const dialog = page.getByRole("dialog", { name: sheet, exact: true });
    await expect(dialog).toBeVisible();
    await expect(chooser).toHaveCount(0);
    await dialog.getByRole("button", { name: "Zurück" }).click();
    await expect(chooser).toBeVisible();
  }

  await chooser.getByRole("button", { name: /^Ganze Diashow speichern/ }).click();
  const fileSheet = page.getByRole("dialog", { name: "Ganze Diashow speichern", exact: true });
  const download = page.waitForEvent("download");
  await fileSheet.getByRole("button", { name: "Datei sichern" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.glissando$/);
  await expect(fileSheet.getByText("In Downloads gesichert.")).toBeVisible();

  await fileSheet.getByRole("button", { name: "Schließen" }).click();
  await expect(fileSheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Teilen", exact: true })).toBeFocused();
});

test("E2E-205 offline, the Share sheet marks the link and the TV as needing the Glissando server and still makes a video row available", async ({
  page,
}) => {
  await openServerSlideshow(page);
  const onTv = page.getByRole("button", { name: "Am Fernseher", exact: true });
  await expect(onTv).toBeEnabled();

  await page.context().setOffline(true);

  await expect(onTv).toBeDisabled();
  await expect(onTv).toHaveAccessibleDescription(NEEDS_SERVER);
  // Forced: Playwright waits out `aria-disabled`, and a person can still press it.
  await onTv.click({ force: true });
  await expect(page.getByRole("status").filter({ hasText: NEEDS_SERVER })).toBeVisible();
  const chooser = await openShare(page);
  const link = chooser.getByRole("button", { name: /^Link schicken/ });
  const tv = chooser.getByRole("button", { name: /^Auf einem Fernseher zeigen/ });
  const video = chooser.getByRole("button", { name: /^Video schicken/ });
  for (const row of [link, tv]) {
    await expect(row).toBeDisabled();
    await expect(row).toContainText(NEEDS_SERVER);
  }
  await expect(video).toBeEnabled();
  await expect(video).toContainText("Empfohlen");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await expect(link).toBeDisabled();
      await expectNoSidewaysOverflow(page, `offline ${colorScheme} ${String(viewport.width)} px`);
    }
  }

  await page.context().setOffline(false);

  await expect(link).toBeEnabled();
  await expect(link).toContainText("Empfohlen");
  await expect(tv).toBeEnabled();
});
