// Spec: docs/dev/share_link/END_TO_END.md
import { expect, type Page, test } from "@playwright/test";
import { GERMAN_BROWSER } from "./support/app";
import { COPY_NOTE, makeDeviceLink, openDeviceLinkSheet } from "./support/device-link";
import { expectNoSidewaysOverflow } from "./support/overflow";

test.use(GERMAN_BROWSER);

const PHONES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
] as const;

async function expectFitsPhones(page: Page, state: string): Promise<void> {
  const size = page.viewportSize();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const phone of PHONES) {
      await page.setViewportSize(phone);
      await expectNoSidewaysOverflow(page, `${state} ${colorScheme} ${String(phone.width)} px`);
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  if (size !== null) await page.setViewportSize(size);
}

test("E2E-203 a slideshow on this device gets a link through a copy on the Glissando server, and the link plays it", async ({
  page,
}) => {
  const { server, sheet } = await openDeviceLinkSheet(page);
  await expect(sheet.getByRole("button", { name: "Link erstellen" })).toBeVisible();
  expect(server.slideshows).toEqual([]);

  const url = await makeDeviceLink(sheet);
  await expect(sheet).toContainText(/Zeigt die Diashow, wie sie am .+ war\./);
  await expect(sheet.getByRole("button", { name: "Link aktualisieren" })).toBeVisible();
  expect(server.slideshows.map((record) => record.linkCopyPictures?.size)).toEqual([2]);

  const recipient = await page.context().newPage();
  server.attachPage(recipient);
  // The fresh import's analysis passes would share the CPU with the recipient's player.
  await page.close();
  await recipient.goto(url);
  await expect(recipient.locator("html")).toHaveAttribute("data-state", "start");
  await recipient.getByRole("button", { name: "Abspielen" }).click();
  await expect(recipient.locator("html")).toHaveAttribute("data-state", "playing");
});

test("E2E-204 turning the link off removes the copy, and the sheet fits a phone before and after the copy", async ({
  page,
}) => {
  const { server, sheet } = await openDeviceLinkSheet(page);
  await expect(sheet.getByRole("button", { name: "Link erstellen" })).toBeVisible();
  await expectFitsPhones(page, "before");
  await makeDeviceLink(sheet);
  expect(server.slideshows).toHaveLength(1);
  await expectFitsPhones(page, "link");

  await sheet.getByRole("button", { name: "Link ausschalten" }).click();
  await page
    .getByRole("dialog", { name: "Link ausschalten?" })
    .getByRole("button", { name: "Link ausschalten" })
    .click();
  await expect(page.getByRole("status").filter({ hasText: "Link ausgeschaltet" })).toBeVisible();
  const chooser = page.getByRole("dialog", { name: "Teilen", exact: true });
  const row = chooser.getByRole("button", { name: /^Link schicken/ });
  await expect(row).toContainText(COPY_NOTE);
  expect(server.slideshows).toEqual([]);

  await row.click();
  await expect(sheet.getByRole("button", { name: "Link erstellen" })).toBeVisible();
});
