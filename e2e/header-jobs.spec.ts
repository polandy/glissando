// Spec: docs/dev/app/HEADER.md
import { expect, test, type Page } from "@playwright/test";
import { createSlideshow, GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { holdBlobReads } from "./support/hold-blob-reads";
import { holdImmichImages } from "./support/hold-immich-images";
import { holdObjectNetwork } from "./support/hold-object-network";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { seedServerSlideshow } from "./support/seed-server-slideshow";
import { chooseShareRow } from "./support/share";

test.use(GERMAN_BROWSER);

/** Starts saving the open slideshow as a file and leaves for the library while it is held. */
async function exportInBackground(page: Page): Promise<() => Promise<void>> {
  await chooseShareRow(page, /^Glissando-Datei/);
  const sheet = page.getByRole("dialog", { name: "Glissando-Datei" });
  await expect(sheet).toContainText(/[\d,]+ MB/);
  const releaseExport = await holdBlobReads(page);
  await sheet.getByRole("button", { name: "Datei sichern" }).click();
  const exporting = page.getByRole("banner").getByRole("status").filter({ hasText: "Speichere" });
  await expect(exporting).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await page.getByRole("button", { name: "Schließen" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Zurück" }).click();
  await expect(page.getByRole("button", { name: /^Juli 2025/ })).toBeVisible();
  return releaseExport;
}

test("E2E-177 at 320 px the library header fits while slideshows are saved and searched", async ({
  page,
}) => {
  const releaseObjectNetwork = await holdObjectNetwork(page);
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  const releaseExport = await exportInBackground(page);
  const banner = page.getByRole("banner");
  const exporting = banner.getByRole("status").filter({ hasText: "Speichere" });
  const search = banner.getByRole("progressbar", { name: "Motive werden gesucht" });

  for (const { width, height } of [
    { width: 320, height: 640 },
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 1194, height: 834 },
  ]) {
    await page.setViewportSize({ width, height });
    await expect(search).toBeVisible();
    await expect(exporting).toBeVisible();
    await expect(banner.getByRole("button", { name: "Neue Diashow" })).toBeVisible();
    const spills = await banner
      .getByRole("navigation")
      .evaluate((crumbs) => crumbs.scrollWidth > crumbs.clientWidth);
    expect(spills, `wordmark under the rings at ${width}px`).toBe(false);
    const wordmark = await banner.getByText("Glissando", { exact: true }).boundingBox();
    expect((wordmark?.width ?? 0) > 1, `wordmark shown at ${width}px`).toBe(width >= 360);
    await expectNoSidewaysOverflow(page, `library ${width}x${height}`);
  }

  await releaseExport();
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(exporting).toHaveCount(0);
  await expect(search).toBeVisible();
  const alone = await banner.getByText("Glissando", { exact: true }).boundingBox();
  expect(alone?.width ?? 0, "wordmark beside one ring").toBeGreaterThan(1);
  const aloneSpills = await banner
    .getByRole("navigation")
    .evaluate((crumbs) => crumbs.scrollWidth > crumbs.clientWidth);
  expect(aloneSpills, "wordmark under the one ring at 320px").toBe(false);
  await expectNoSidewaysOverflow(page, "library 320x640 with one ring");
  releaseObjectNetwork();
});

const SERVER_TITLE = "Sommer auf dem Server";

test("E2E-179 the library header hides its wordmark while a save, a server copy and a search run", async ({
  page,
}) => {
  const releaseObjectNetwork = await holdObjectNetwork(page);
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await seedServerSlideshow(page, SERVER_TITLE);
  const originals = await holdImmichImages(page, "original");
  await page.reload();
  const releaseExport = await exportInBackground(page);
  await page
    .getByRole("region", { name: "Auf deinem Glissando-Server" })
    .getByRole("button", { name: new RegExp(SERVER_TITLE) })
    .click();
  await page.getByRole("button", { name: "Mehr" }).click();
  await page.getByRole("menuitem", { name: /Kopie auf diesem Gerät behalten/ }).click();
  originals.arm();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Herunterladen und behalten" })
    .click();
  await originals.firstHeld;
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  const banner = page.getByRole("banner");
  await expect(banner.getByRole("status").filter({ hasText: "wird kopiert" })).toBeAttached();
  await expect(banner.getByRole("status").filter({ hasText: "Speichere" })).toBeAttached();
  const search = banner.getByRole("progressbar", { name: "Motive werden gesucht" });

  // The picture-frame card arrives once Immich answers; the overflow check needs it laid out.
  await expect(page.getByRole("button", { name: "Einrichten" })).toBeVisible();

  for (const { width, height } of [
    { width: 320, height: 640 },
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 1194, height: 834 },
  ]) {
    await page.setViewportSize({ width, height });
    await expect(search).toBeVisible();
    const spills = await banner
      .getByRole("navigation")
      .evaluate((crumbs) => crumbs.scrollWidth > crumbs.clientWidth);
    expect(spills, `wordmark under the rings at ${width}px`).toBe(false);
    const wordmark = await banner.getByText("Glissando", { exact: true }).boundingBox();
    expect((wordmark?.width ?? 0) > 1, `wordmark shown at ${width}px`).toBe(width > 720);
    await expectNoSidewaysOverflow(page, `library ${width}x${height} with three rings`);
  }

  originals.release();
  await releaseExport();
  releaseObjectNetwork();
});
