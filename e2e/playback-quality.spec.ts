// Spec: docs/dev/server_library/IMAGE.md
import { expect, test, type Page } from "@playwright/test";
import { GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { LIBRARY_PAGE } from "./support/fake-glissando-server";
import { seedServerSlideshow } from "./support/seed-server-slideshow";

test.use(GERMAN_BROWSER);

const TITLE = "Sommer auf dem Server";
const QUALITY_GROUP = "Bildqualität von Server-Diashows";
const SERVER_SECTION = "Auf deinem Glissando-Server";

async function serverShowOnTheServer(page: Page) {
  const server = await seedServerSlideshow(page, TITLE);
  await openApp(page);
  return server;
}

async function chooseQuality(page: Page, name: string): Promise<void> {
  // The loaded library adds a header button that shifts the gear, which would lose the click.
  await expect(page.getByRole("region", { name: SERVER_SECTION })).toBeVisible();
  await page.getByRole("button", { name: "Einstellungen", exact: true }).click();
  const group = page.getByRole("dialog", { name: "Einstellungen" }).getByRole("radiogroup", {
    name: QUALITY_GROUP,
  });
  await group.getByRole("radio", { name, exact: true }).check();
  await page.keyboard.press("Escape");
}

async function playTheServerShow(page: Page): Promise<void> {
  await page
    .getByRole("region", { name: SERVER_SECTION })
    .getByRole("button", { name: new RegExp(TITLE) })
    .click();
  await page.getByRole("button", { name: "Abspielen", exact: true }).last().click();
}

test("E2E-046 a server slideshow plays Immich's previews at Standard (1440) and prepares the originals at Large (4K)", async ({
  page,
}) => {
  const server = await serverShowOnTheServer(page);

  await chooseQuality(page, "Standard");
  await playTheServerShow(page);
  await expect(page.getByRole("dialog", { name: TITLE })).toBeVisible();
  await expect
    .poll(() => new Set(server.previewsAsked).size)
    .toBe(LIBRARY_PAGE.assets.items.length);
  expect(server.originalsAsked).toEqual([]);

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await chooseQuality(page, "Groß");
  await playTheServerShow(page);
  await expect(page.getByRole("dialog", { name: TITLE })).toBeVisible();
  await expect.poll(() => server.originalsAsked.length).toBeGreaterThan(0);
});
