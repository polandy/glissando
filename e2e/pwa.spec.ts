// Spec: docs/dev/app/INSTALLING_AND_OFFLINE.md
import { expect, test, type Page } from "@playwright/test";
import { createSlideshow, GERMAN_BROWSER } from "./support/app";
import { BELOW_PATH, BELOW_PATH_URL } from "./support/below-path";
import { openApp } from "./support/browser";
import { holdBlobReads } from "./support/hold-blob-reads";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { NEXT_BUILD_URL } from "./support/next-build";
import { NEXT_BUILD_COMMIT, NEXT_BUILD_COOKIE } from "./support/next-build-plugin";

test.use(GERMAN_BROWSER);

const OFFLINE_STATUS = "Funktioniert offline · gespeichert auf diesem Gerät";
const OFFLINE_STATUS_NARROW = "Funktioniert offline · auf diesem Gerät";
const NO_CONNECTION_STATUS = "Keine Verbindung · Diashows auf diesem Gerät funktionieren weiter";
const NO_CONNECTION_STATUS_NARROW = "Keine Verbindung · funktioniert auf diesem Gerät weiter";

function statusBar(page: Page) {
  return page.getByRole("contentinfo");
}

/** Stands in for Chromium's install offer, which headless browsers never make. */
async function offerInstallPrompt(page: Page): Promise<void> {
  await page.evaluate(() => {
    const userChoice = Promise.resolve({ outcome: "dismissed" });
    const offer = new Event("beforeinstallprompt", { cancelable: true });
    window.dispatchEvent(Object.assign(offer, { prompt: () => Promise.resolve(), userChoice }));
  });
}

test.describe("with the service worker", () => {
  test.use({ serviceWorkers: "allow" });

  test.beforeEach(({ browserName }) => {
    test.skip(
      browserName === "webkit",
      "Playwright's WebKit fails an offline navigation before its service worker can answer it",
    );
    test.skip(
      browserName === "firefox",
      "Playwright's Firefox answers offline from its HTTP cache, so the case passes without the service worker's cache",
    );
  });

  test("E2E-018 after one load the app starts offline with its library", async ({
    page,
    context,
  }) => {
    await openApp(page);
    await installServiceWorker(page);
    await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
    await page.getByRole("button", { name: "Zurück" }).click();
    await expect(page.getByRole("heading", { name: "Deine Diashows" })).toBeVisible();

    await context.setOffline(true);
    await page.reload();

    await expect(page.getByRole("heading", { name: "Deine Diashows" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Juli 2025/ })).toBeVisible();
    await expect(statusBar(page)).toContainText(NO_CONNECTION_STATUS);

    await context.setOffline(false);
    await expect(statusBar(page)).toContainText(OFFLINE_STATUS);
  });

  test("E2E-053 below a path, as on GitHub Pages, the app installs there and starts offline", async ({
    page,
    context,
  }) => {
    await openApp(page, BELOW_PATH_URL);
    const scope = await installServiceWorker(page);
    expect(new URL(scope).pathname).toBe(BELOW_PATH);

    await context.setOffline(true);
    await page.reload();

    await expect(page.getByRole("heading", { name: "Bilder rein, Diashow raus." })).toBeVisible();
    await expect(statusBar(page)).toContainText(NO_CONNECTION_STATUS);
  });
});

test.describe("with a newer build to update to", () => {
  test.use({ serviceWorkers: "allow" });

  test.beforeEach(({ browserName }) => {
    test.skip(
      browserName === "webkit",
      "Playwright's WebKit never checks for a new service worker on a reload, only on registration.update()",
    );
  });

  test("E2E-139 a new version shows as ready, and reloading switches to it", async ({
    page,
    context,
  }) => {
    await openApp(page, NEXT_BUILD_URL);
    await installServiceWorker(page);
    await expectRunningNextBuild(page, false);

    await context.addCookies([{ ...NEXT_BUILD_COOKIE, url: NEXT_BUILD_URL }]);
    await page.reload();

    await expect(statusBar(page)).toContainText(UPDATE_STATUS);
    // The old version runs on until the reload.
    await expectRunningNextBuild(page, false, "Einstellungen · neue Version bereit");

    await statusBar(page).getByRole("button", { name: "Jetzt neu laden" }).click();

    await expect(statusBar(page)).toContainText(OFFLINE_STATUS);
    await expect(statusBar(page)).not.toContainText(UPDATE_STATUS);
    await expectRunningNextBuild(page, true);
  });

  test("E2E-208 a new version offers no reload while all slideshows are being saved", async ({
    page,
    context,
  }) => {
    await openApp(page, NEXT_BUILD_URL);
    await installServiceWorker(page);
    await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
    await page.getByRole("button", { name: "Zurück" }).click();
    await expect(page.getByRole("button", { name: /^Juli 2025/ })).toBeVisible();
    await context.addCookies([{ ...NEXT_BUILD_COOKIE, url: NEXT_BUILD_URL }]);
    await page.reload();
    const reload = statusBar(page).getByRole("button", { name: "Jetzt neu laden" });
    await expect(reload).toBeVisible();

    const releaseExport = await holdBlobReads(page);
    await page.getByRole("button", { name: "Einstellungen · neue Version bereit" }).click();
    const settings = page.getByRole("dialog", { name: "Einstellungen" });
    const version = settings.getByRole("region", { name: "Version" });
    const update = version.getByRole("button", { name: "Neu laden zum Aktualisieren" });
    await expect(update).toBeVisible();
    await settings.getByRole("button", { name: /^Alle Diashows speichern/ }).click();
    for (const size of SCREEN_SIZES) {
      await page.setViewportSize(size);
      await expect(version).toContainText(HELD_STATUS);
      await expect(update).toBeHidden();
      await expectNoSidewaysOverflow(page, `settings ${size.width}x${size.height}`);
    }
    await page.keyboard.press("Escape");
    await expect(settings).toBeHidden();

    for (const size of SCREEN_SIZES) {
      await page.setViewportSize(size);
      await expect(statusBar(page).getByText(HELD_STATUS).filter({ visible: true })).toBeVisible();
      await expect(reload).toBeHidden();
      await expectNoSidewaysOverflow(page, `library ${size.width}x${size.height}`);
    }

    const download = page.waitForEvent("download");
    await releaseExport();
    expect((await download).suggestedFilename()).toMatch(/\.zip$/);
    await expect(reload).toBeVisible();
  });
});

const UPDATE_STATUS = "Neue Version bereit";
const HELD_STATUS = "erst Import, Speichern oder Hinzufügen abschließen";
const SCREEN_SIZES = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 1194, height: 834 },
] as const;

/** Opens the settings, checks which build their version names, and closes them again. */
async function expectRunningNextBuild(
  page: Page,
  next: boolean,
  settingsButton = "Einstellungen",
): Promise<void> {
  await page.getByRole("button", { name: settingsButton, exact: true }).click();
  const version = page.getByRole("dialog", { name: "Einstellungen" }).getByRole("region", {
    name: "Version",
  });
  await expect(version).toContainText(/Glissando \d+\.\d+\.\d+/);
  if (next) {
    await expect(version).toContainText(NEXT_BUILD_COMMIT);
  } else {
    await expect(version).not.toContainText(NEXT_BUILD_COMMIT);
  }
  await page.keyboard.press("Escape");
  await expect(version).toBeHidden();
}

/** Waits for the first service worker and reloads into it; returns the worker's scope. */
async function installServiceWorker(page: Page): Promise<string> {
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  return scope;
}

test("E2E-019 the start screen footer offers the install guide where the browser has no install prompt", async ({
  page,
  browserName,
}) => {
  await openApp(page);
  await expect(statusBar(page)).toContainText(OFFLINE_STATUS);
  const installAsApp = statusBar(page).getByRole("button", { name: "Als App installieren" });

  if (browserName === "chromium") {
    // Chromium offers its own install prompt, and headless Chromium never does: no hint.
    await expect(statusBar(page).getByRole("button")).toHaveCount(0);
    return;
  }

  await installAsApp.click();
  if (browserName === "firefox") {
    const guide = page.getByRole("dialog", { name: "Firefox installiert keine Apps" });
    await expect(guide).toContainText("Glissando läuft hier trotzdem offline");
    await expect(guide).toContainText("öffne Glissando in Chrome, Edge oder Safari");
  } else {
    const guide = page.getByRole("dialog", { name: "Glissando als App" });
    await expect(guide.getByRole("listitem")).toHaveText([
      "Öffne das Menü Ablage",
      "Wähle Zum Dock hinzufügen …",
      "Klicke auf Hinzufügen",
    ]);
  }
});

test("E2E-174 on a narrow phone the install hint takes its own line below the status text", async ({
  page,
}) => {
  await openApp(page);
  await expect(statusBar(page)).toContainText(OFFLINE_STATUS);
  await offerInstallPrompt(page);
  const install = statusBar(page).getByRole("button", { name: "App installieren" });
  await expect(install).toBeVisible();

  await page.setViewportSize({ width: 320, height: 640 });
  const text = statusBar(page).getByText("auf diesem Gerät").filter({ visible: true });
  await expect(text).toBeVisible();
  const textBox = await text.boundingBox();
  const buttonBox = await install.boundingBox();
  if (textBox === null || buttonBox === null) {
    throw new Error("the status bar is not laid out");
  }
  expect(buttonBox.y).toBeGreaterThanOrEqual(textBox.y + textBox.height);

  for (const { width, height } of [
    { width: 320, height: 640 },
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 1194, height: 834 },
  ]) {
    await page.setViewportSize({ width, height });
    await expect(install).toBeVisible();
    await expectNoSidewaysOverflow(page, `${width}x${height}`);
  }
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`E2E-165 the status line never makes the library scroll sideways (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openApp(page);
    for (const { width, height, status } of [
      { width: 320, height: 640, status: OFFLINE_STATUS_NARROW },
      { width: 360, height: 800, status: OFFLINE_STATUS_NARROW },
      { width: 390, height: 844, status: OFFLINE_STATUS_NARROW },
      { width: 412, height: 915, status: OFFLINE_STATUS_NARROW },
      { width: 1194, height: 834, status: OFFLINE_STATUS },
    ]) {
      await page.setViewportSize({ width, height });
      await expect(statusBar(page)).toContainText(status);
      await expectNoSidewaysOverflow(page, `${width}x${height}`);
    }
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`E2E-166 losing the connection changes the status line without a reload or sideways scrolling (${colorScheme})`, async ({
    page,
    context,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openApp(page);
    await expect(statusBar(page)).toContainText(OFFLINE_STATUS);

    await context.setOffline(true);

    for (const { width, height, status } of [
      { width: 320, height: 640, status: NO_CONNECTION_STATUS_NARROW },
      { width: 360, height: 800, status: NO_CONNECTION_STATUS_NARROW },
      { width: 390, height: 844, status: NO_CONNECTION_STATUS_NARROW },
      { width: 412, height: 915, status: NO_CONNECTION_STATUS_NARROW },
      { width: 1194, height: 834, status: NO_CONNECTION_STATUS },
    ]) {
      await page.setViewportSize({ width, height });
      await expect(statusBar(page)).toContainText(status);
      await expectNoSidewaysOverflow(page, `${width}x${height}`);
    }

    await context.setOffline(false);
    await expect(statusBar(page)).toContainText(OFFLINE_STATUS);
  });
}
