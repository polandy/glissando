import { expect, test } from "@playwright/test";
import { GERMAN_BROWSER } from "../support/app";
import { chooseShareRow, openShare } from "../support/share";
import { openServerSlideshow } from "../support/tv";
import { tourShot } from "./tour-kit";

test.use(GERMAN_BROWSER);

const SHARE_ROUTE = /\/api\/library\/slideshows\/[^/]+\/share$/;
const HTTP_SERVER_ERROR = 500;

test("tour: the server shelf, the server slideshow, the Share sheet and the link sheet", async ({
  page,
}) => {
  await openServerSlideshow(page);
  await expect(page.getByRole("button", { name: "Am Fernseher", exact: true })).toBeVisible();
  await tourShot(page, "server", "slideshow");

  const share = await openShare(page);
  await expect(share.getByRole("button", { name: /^Link schicken/ })).toBeVisible();
  await tourShot(page, "server", "share");
  await page.getByRole("button", { name: "Schließen" }).click();

  // The first link request waits, then fails; the second one is answered by the fake.
  let fail = (): void => undefined;
  const held = new Promise<void>((resolve) => {
    fail = resolve;
  });
  let heldOnce = false;
  await page.route(SHARE_ROUTE, async (route) => {
    if (heldOnce) return route.fallback();
    heldOnce = true;
    await held;
    return route.fulfill({ status: HTTP_SERVER_ERROR, json: { error: "broken" } });
  });
  await chooseShareRow(page, "link");
  const sheet = page.getByRole("dialog", { name: "Link schicken" });
  await expect(sheet).toBeVisible();
  await tourShot(page, "link", "making");
  fail();
  await expect(sheet.getByRole("alert")).toBeVisible();
  await tourShot(page, "link", "error");

  await page.keyboard.press("Escape");
  await page
    .getByRole("dialog", { name: "Teilen", exact: true })
    .getByRole("button", { name: /^Link schicken/ })
    .click();
  await expect(sheet.getByRole("status", { name: "Link" })).toHaveText(/\/s\/[\w-]{22}$/);
  await tourShot(page, "link", "on");
  await sheet.getByRole("button", { name: "Ändern" }).click();
  await expect(sheet.getByRole("radio", { name: "30 Tage lang" })).toBeVisible();
  await tourShot(page, "link", "expiry");
  await sheet.getByRole("button", { name: "Fertig" }).click();

  await page.getByRole("button", { name: "Bibliothek", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Auf deinem Glissando-Server" })).toBeVisible();
  await tourShot(page, "server", "shelf");
});
