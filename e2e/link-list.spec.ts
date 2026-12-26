// Spec: docs/dev/share_link/LINK_LIST.md
import { expect, type Locator, type Page, test } from "@playwright/test";
import { GERMAN_BROWSER } from "./support/app";
import { makeDeviceLink, openDeviceLinkSheet } from "./support/device-link";
import type { LibraryRecord } from "./support/fake-glissando-server";
import { expectNoSidewaysOverflow } from "./support/overflow";

test.use(GERMAN_BROWSER);

const SIZES = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 744, height: 1133 },
  { width: 1194, height: 834 },
] as const;
const ROW = /^Links zu Diashows auf Geräten/;

declare global {
  interface Window {
    /** What the page put on the clipboard; engines differ in who may read the real one. */
    copiedTexts: string[];
  }
}

async function recordCopies(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.copiedTexts = [];
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: (text: string) => {
          window.copiedTexts.push(text);
          return Promise.resolve();
        },
      },
    });
  });
}

const settings = (page: Page) => page.getByRole("dialog", { name: "Einstellungen" });
const links = (page: Page) => page.getByRole("dialog", { name: "Links", exact: true });

/** From the link sheet of a slideshow to the library. */
async function leaveSlideshow(page: Page, sheet: Locator): Promise<void> {
  await sheet.getByRole("button", { name: "Schließen" }).click();
  await page.getByRole("button", { name: "Bibliothek" }).click();
}

async function openSettings(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Einstellungen", exact: true }).click();
  await expect(settings(page).getByRole("button", { name: ROW })).toBeVisible();
}

/** `made`, under another title and with an end of its own. */
const another = (made: LibraryRecord, title: string, expiresAt: string | null): LibraryRecord => ({
  ...made,
  id: `copy-${title}`,
  document: { ...made.document, slideshow: { ...made.document.slideshow, title } },
  share: {
    token: `fakeShareToken${String(title.length).padStart(8, "0")}`,
    createdAt: "2026-10-11T09:30:00.000Z",
    expiresAt,
  },
});

test("E2E-214 a link its browser forgot is found again in the settings, copied, played and turned off", async ({
  page,
}) => {
  await recordCopies(page);
  const { server, sheet } = await openDeviceLinkSheet(page);
  const url = await makeDeviceLink(sheet);
  await page.evaluate(() => {
    localStorage.removeItem("glissando.linkCopies");
  });
  await leaveSlideshow(page, sheet);

  await openSettings(page);
  await settings(page).getByRole("button", { name: ROW }).click();
  const row = links(page).getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("2 Bilder");
  await expect(row).toContainText("Noch nie geöffnet");
  await expect(row).not.toContainText("von diesem Gerät");
  await row.getByRole("button", { name: /^Link zu .+ kopieren$/ }).click();
  await expect(row.getByText("Kopiert")).toBeVisible();
  expect(await page.evaluate(() => window.copiedTexts)).toEqual([url]);

  const recipient = await page.context().newPage();
  server.attachPage(recipient);
  await recipient.goto(url);
  await recipient.getByRole("button", { name: "Abspielen" }).click();
  await expect(recipient.locator("html")).toHaveAttribute("data-state", "playing");

  await row.getByRole("button", { name: /^Link zu .+ ausschalten$/ }).click();
  await page
    .getByRole("dialog", { name: "Link ausschalten?" })
    .getByRole("button", { name: "Link ausschalten" })
    .click();
  await expect(page.getByRole("status").filter({ hasText: "Link ausgeschaltet" })).toBeVisible();
  await expect(links(page).getByRole("heading", { name: "Hier stehen deine Links" })).toBeVisible();
  await expect(row).toHaveCount(0);
  expect(server.slideshows).toEqual([]);

  await recipient.reload();
  await expect(recipient.locator("html")).toHaveAttribute("data-state", "gone");
});

test("E2E-215 back leads from the links to the settings, Close closes both, and nothing scrolls sideways", async ({
  page,
}) => {
  const { server, sheet } = await openDeviceLinkSheet(page);
  await makeDeviceLink(sheet);
  const [made] = server.slideshows;
  if (made === undefined) throw new Error("the case made no link");
  const longTitle = "Wochenende in den Bergen mit allen Kindern und Großeltern";
  server.slideshows.push(
    another(made, longTitle, "2999-01-24T09:30:00.000Z"),
    another(made, "Geburtstag im Garten", "2020-12-02T09:30:00.000Z"),
  );
  await leaveSlideshow(page, sheet);
  await openSettings(page);
  const entry = settings(page).getByRole("button", { name: ROW });

  await entry.click();
  await expect(links(page).getByRole("listitem")).toHaveCount(3);
  await expect(links(page).getByText("von diesem Gerät")).toHaveCount(1);
  await page.goBack();
  await expect(settings(page)).toBeVisible();
  await expect(entry).toBeFocused();

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of SIZES) {
      await page.setViewportSize(size);
      const state = `${colorScheme} ${String(size.width)} px`;
      await expectNoSidewaysOverflow(page, `settings ${state}`);
      await entry.click();
      await expect(links(page).getByRole("listitem")).toHaveCount(3);
      await expectNoSidewaysOverflow(page, `links ${state}`);
      await links(page).getByRole("button", { name: "Zurück" }).click();
      await expect(entry).toBeFocused();
    }
  }

  await entry.click();
  await links(page).getByRole("button", { name: "Schließen" }).click();
  await expect(page.getByRole("heading", { name: "Auf diesem Gerät" })).toBeVisible();
  await expect(links(page)).toBeHidden();
  await expect(settings(page)).toBeHidden();
});

test("E2E-216 without the server the settings' Links row waits, and an open list only copies", async ({
  page,
  context,
}) => {
  const { sheet } = await openDeviceLinkSheet(page);
  await makeDeviceLink(sheet);
  await leaveSlideshow(page, sheet);
  await openSettings(page);
  const entry = settings(page).getByRole("button", { name: ROW });

  await context.setOffline(true);
  await expect(entry).toHaveAttribute("aria-disabled", "true");
  await expect(entry).toContainText("Braucht eine Verbindung zu deinem Glissando-Server.");
  await context.setOffline(false);
  await expect(entry).toHaveAttribute("aria-disabled", "false");

  await entry.click();
  await expect(links(page).getByRole("listitem")).toHaveCount(1);
  await context.setOffline(true);
  await expect(
    links(page).getByText(/^Braucht eine Verbindung .+ Du siehst den Stand/),
  ).toBeVisible();
  const turnOff = links(page).getByRole("button", { name: /ausschalten$/ });
  await expect(turnOff).toHaveAttribute("aria-disabled", "true");
  await expect(links(page).getByRole("listitem")).toHaveCount(1);
  await context.setOffline(false);
  await expect(turnOff).toHaveAttribute("aria-disabled", "false");
});
