// Spec: docs/dev/app/FRAME.md
import { expect, test, type Locator, type Page } from "@playwright/test";
import { GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { fakeGlissandoServer, immichFixture } from "./support/fake-glissando-server";
import { pictureTakenOn } from "./support/media";
import { clickSwitch } from "./support/switch";

test.use(GERMAN_BROWSER);

/** The fixture albums (`src/immich/fixtures/albums.json`), by name. */
const LANDSCAPES_ALBUM_ID = "81d82341-f78f-43b8-8b6a-9e156b52f550";

/** Any fixed start for the page's clock; the case only counts time from it. */
const CLOCK_START = new Date("2026-01-01T12:00:00Z").getTime();
/** Moved past the install moment, since holding the clock at an earlier time is refused. */
const CLOCK_HOLD_MS = 60_000;

function setUpCard(page: Page): Locator {
  return page.getByRole("button", { name: "Einrichten", exact: true });
}

function startFrameButton(page: Page): Locator {
  return page.getByRole("button", { name: "Rahmen starten" });
}

function exitButton(page: Page): Locator {
  return page.getByRole("button", { name: "‹ Rahmen verlassen" });
}

function albumTile(page: Page, name: string): Locator {
  return page.getByRole("button", { name: new RegExp(name) });
}

/** A setting's switch, found by its accessible name. */
function settingSwitch(page: Page, label: string): Locator {
  return page.getByRole("switch", { name: label, exact: true });
}

/** Toggles a setting switch the way a tap on it lands (`clickSwitch`). */
function toggleSwitch(page: Page, label: string): Promise<void> {
  return clickSwitch(settingSwitch(page, label));
}

/** The photo is drawn before the app loads, since a frame started by a link asks at once. */
async function openAppWithServer(page: Page, path = "/"): Promise<void> {
  const photo = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;
  await fakeGlissandoServer(page, () => photo);
  await openApp(page, path);
}

test("E2E-047 the picture frame is set up from the start screen, runs full screen and its tap controls exit back to the start screen on both the button and Esc", async ({
  page,
}) => {
  // The held clock keeps the tap controls up instead of racing their 4 s auto-hide.
  await openAppWithServer(page);

  await expect(page.getByText("Bilderrahmen", { exact: true })).toBeVisible();
  await setUpCard(page).click();

  // Both screens once stayed mounted; the start button in view proves the set-up screen is gone.
  await expect(startFrameButton(page)).toBeInViewport();
  await expect(page.getByRole("button", { name: "Neue Diashow" })).toHaveCount(0);

  await albumTile(page, "Landscapes Lab").click();
  await expect(albumTile(page, "Landscapes Lab")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("3 Bilder · endlos", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "10 s" }).click();
  await expect(page.getByRole("button", { name: "10 s" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Neueste zuerst" }).click();
  await expect(page.getByRole("button", { name: "Neueste zuerst" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await toggleSwitch(page, "Uhr anzeigen");
  await toggleSwitch(page, "Datum und Ort anzeigen");
  await expect(settingSwitch(page, "Uhr anzeigen")).not.toBeChecked();
  await expect(settingSwitch(page, "Datum und Ort anzeigen")).not.toBeChecked();

  // The player draws on the held page clock, so it never competes with the taps below.
  await page.clock.install({ time: CLOCK_START });
  await page.clock.pauseAt(CLOCK_START + CLOCK_HOLD_MS);

  await startFrameButton(page).click();
  await expect(exitButton(page)).toBeVisible();
  await expect(page.getByRole("application", { name: "Bilderrahmen" })).toHaveAttribute(
    "aria-busy",
    "false",
  );

  // Proven by opacity: the idle pill is in the DOM, so `toBeVisible` cannot tell.
  await expect(exitButton(page)).toHaveCSS("opacity", "0");
  await page.getByTestId("frame-stage").click();
  await expect(exitButton(page)).toHaveCSS("opacity", "1");
  const pauseButton = page.getByRole("button", { name: "Pause" });
  await expect(pauseButton).toBeVisible();
  await expect(page.getByRole("button", { name: "Weiter ›" })).toBeVisible();
  await pauseButton.click();
  await expect(page.getByRole("button", { name: "Weiter", exact: true })).toBeVisible();

  // Exit (the running frame sits over the start screen, not its set-up screen: `src/app/navigation/route.ts`).
  await exitButton(page).click();
  await expect(setUpCard(page)).toBeVisible();
  await expect(exitButton(page)).toHaveCount(0);

  // The set-up choices survive the round trip (E2E-048 covers a full reload).
  await setUpCard(page).click();
  await expect(albumTile(page, "Landscapes Lab")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "10 s" })).toHaveAttribute("aria-pressed", "true");

  await startFrameButton(page).click();
  await expect(exitButton(page)).toBeVisible();
  await expect(page.getByRole("application", { name: "Bilderrahmen" })).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await page.getByTestId("frame-stage").click();
  await expect(exitButton(page)).toHaveCSS("opacity", "1");
  await page.keyboard.press("Escape");
  await expect(setUpCard(page)).toBeVisible();
  await expect(exitButton(page)).toHaveCount(0);
});

test("E2E-048 the picture frame's set-up choices survive a reload", async ({ page }) => {
  await openAppWithServer(page);
  await setUpCard(page).click();

  await albumTile(page, "Faces Lab").click();
  await page.getByRole("button", { name: "1 min" }).click();
  await page.getByRole("button", { name: "Älteste zuerst" }).click();
  await toggleSwitch(page, "Uhr anzeigen");
  await toggleSwitch(page, "Datum und Ort anzeigen");

  // The album is only remembered once a frame actually starts with it.
  await startFrameButton(page).click();
  await expect(exitButton(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(setUpCard(page)).toBeVisible();

  await page.reload();
  await setUpCard(page).click();

  await expect(albumTile(page, "Faces Lab")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("6 Bilder · endlos", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "1 min" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Älteste zuerst" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(settingSwitch(page, "Uhr anzeigen")).not.toBeChecked();
  await expect(settingSwitch(page, "Datum und Ort anzeigen")).not.toBeChecked();
});

test("E2E-049 a #frame= link starts the frame directly, skipping set-up", async ({ page }) => {
  await openAppWithServer(page, `/#frame=${LANDSCAPES_ALBUM_ID}`);

  await expect(exitButton(page)).toBeVisible();
  // The default showDate captions place and date; every fake library picture is from Annecy.
  await expect(page.getByTestId("frame-caption-title")).toHaveText("Annecy");
  await expect(page.getByTestId("frame-caption-date")).toHaveText(/\d{4}/);
});

test("E2E-117 the frame's caption names each picture's place above its date, and a picture without a place by its date alone", async ({
  page,
}) => {
  await openAppWithServer(page);
  // The album's newest two; registered after the fake server's routes, so it wins.
  const album = immichFixture<{ assets: { items: { exifInfo: { city: string | null } }[] } }>(
    "search-album",
  );
  const lyon = album.assets.items.find((asset) => asset.exifInfo.city === "Lyon");
  const unplaced = album.assets.items.find((asset) => asset.exifInfo.city === null);
  await page.route(/\/immich\/api\/search\/metadata$/, (route) =>
    route.fulfill({ json: { assets: { items: [lyon, unplaced], nextPage: null } } }),
  );

  await setUpCard(page).click();
  await albumTile(page, "Landscapes Lab").click();
  await page.getByRole("button", { name: "10 s" }).click();
  await page.getByRole("button", { name: "Neueste zuerst" }).click();

  await startFrameButton(page).click();
  await expect(page.getByTestId("frame-caption-title")).toHaveText("Lyon");
  await expect(page.getByTestId("frame-caption-date")).toHaveText("Mi., 19. Juni 2019");

  // Oldest first opens on the picture without a place.
  await page.keyboard.press("Escape");
  await setUpCard(page).click();
  await page.getByRole("button", { name: "Älteste zuerst" }).click();
  await startFrameButton(page).click();
  await expect(page.getByTestId("frame-caption-title")).toHaveText("Di., 18. Juni 2019");
  await expect(page.getByTestId("frame-caption-date")).toHaveCount(0);
});

test("E2E-057 the picture frame card is hidden with its close button, stays hidden after a reload, the frame is still set up from Settings and the card is brought back there", async ({
  page,
}) => {
  await openAppWithServer(page);
  await expect(setUpCard(page)).toBeVisible();

  await page.getByRole("button", { name: "Bilderrahmen-Karte ausblenden" }).click();
  await expect(
    page.getByText("Bilderrahmen ausgeblendet. In den Einstellungen holst du ihn zurück."),
  ).toBeVisible();
  await expect(setUpCard(page)).toHaveCount(0);

  // Waits for both answers, so the card's absence is a choice, not a screen still loading.
  const immichChecked = page.waitForResponse((response) =>
    /\/immich\/api\/server\/version$/.test(response.url()),
  );
  await page.reload();
  await immichChecked;
  await expect(page.getByRole("heading", { name: "Auf deinem Glissando-Server" })).toBeVisible();
  await expect(setUpCard(page)).toHaveCount(0);

  await page.getByRole("button", { name: "Einstellungen" }).click();
  await expect(page.getByText("In diesem Browser ausgeblendet", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Bilderrahmen einrichten" }).click();
  await expect(startFrameButton(page)).toBeInViewport();

  await page.goBack();
  await page.getByRole("button", { name: "Einstellungen" }).click();
  await expect(page.getByText("In diesem Browser ausgeblendet", { exact: true })).toBeVisible();
  await toggleSwitch(page, "Karte auf der Startseite zeigen");
  await expect(page.getByText("Steht über deinen Diashows", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(setUpCard(page)).toBeVisible();
});

test("E2E-058 the picture frame card's undo toast brings the card back at once", async ({
  page,
}) => {
  await openAppWithServer(page);

  await expect(setUpCard(page)).toBeVisible();
  await page.getByRole("button", { name: "Bilderrahmen-Karte ausblenden" }).click();
  await expect(setUpCard(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Rückgängig" }).click();

  await expect(setUpCard(page)).toBeVisible();
});

test("E2E-050 the picture frame card is absent while Immich cannot be reached", async ({
  page,
}) => {
  const immichChecked = page.waitForResponse((response) =>
    /\/immich\/api\/server\/version$/.test(response.url()),
  );
  const libraryChecked = page.waitForResponse((response) =>
    /\/api\/library$/.test(new URL(response.url()).pathname),
  );
  await page.route("**/immich/**", (route) => route.fulfill({ status: 503 }));
  await page.route(/\/api\/library(\/.*)?$/, (route) => route.fulfill({ status: 404 }));

  await openApp(page);
  await Promise.all([immichChecked, libraryChecked]);

  // The rest of the empty start screen renders, so the absence is not a crash.
  await expect(page.getByText("Bilder rein, Diashow raus.", { exact: true })).toBeVisible();
  await expect(page.getByText("Bilderrahmen", { exact: true })).toHaveCount(0);
});
