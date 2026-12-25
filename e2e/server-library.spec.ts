// Spec: docs/dev/server_library/NEW_SLIDESHOW_HOME.md
import {
  expect,
  test,
  type Locator,
  type Page,
  type Route as PlaywrightRoute,
} from "@playwright/test";
import { expectSlideshowScreen, GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { fakeGlissandoServer, LIBRARY_PAGE } from "./support/fake-glissando-server";
import { holdImmichImages } from "./support/hold-immich-images";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { createServerSlideshow } from "./support/server-slideshow";
import { pictureTakenOn } from "./support/media";
import { openImmichFromLibrary, selectLibraryPhotos } from "./support/new-slideshow";

test.use(GERMAN_BROWSER);

const SERVER_TITLE = "Sommer auf dem Server";
const SERVER_TITLE_CARD = { name: new RegExp(`^(Server )?${SERVER_TITLE}`) };
const SLIDESHOW_URL = /\/api\/library\/slideshows\/[^/]+$/;

// The width checks' phone and tablet sizes, the notice's own at 320 and 412 px among them.
const NOTICE_SIZES = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1194, height: 834 },
];
const CREATE_PATH = /\/api\/library\/slideshows$/;

/** Refuses or holds the next `POST /api/library/slideshows`; register after the fake (newest wins). */
async function holdServerCreation(page: Page) {
  let next: ((route: PlaywrightRoute) => Promise<void>) | null = null;
  await page.route(CREATE_PATH, async (route) => {
    const handle = route.request().method() === "POST" ? next : null;
    if (handle === null) return route.fallback();
    next = null;
    return handle(route);
  });
  return {
    refuseNext(): void {
      next = (route) => route.fulfill({ status: 503 });
    },
    holdNext() {
      const asked = Promise.withResolvers<undefined>();
      const released = Promise.withResolvers<undefined>();
      next = async (route) => {
        asked.resolve(undefined);
        await released.promise;
        await route.fallback();
      };
      return { asked: asked.promise, release: () => released.resolve(undefined) };
    },
  };
}

function serverSection(page: Page): Locator {
  return page.getByRole("region", { name: "Auf deinem Glissando-Server" });
}

test("E2E-034 a slideshow created on the Glissando server links its Immich photos, is edited there, copied to this device with its progress in the header, opens as that copy and shows a photo deleted in Immich as missing", async ({
  page,
}) => {
  let jpeg: Uint8Array | null = null;
  const server = await fakeGlissandoServer(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  const originals = await holdImmichImages(page, "original");
  await openApp(page);
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;

  await expect(serverSection(page)).toBeVisible();
  await expect(page.getByText("Noch nichts auf diesem Gerät.")).toBeVisible();

  await createServerSlideshow(page);
  // The storage row lives behind the Fine settings fold (ADR-0048).
  await page.getByRole("button", { name: "Weitere Einstellungen" }).click();
  await expect(page.getByText("Auf deinem Glissando-Server", { exact: true })).toBeVisible();
  expect(server.slideshows).toHaveLength(1);
  expect(server.slideshows[0]?.document.slideshow.pictures).toHaveLength(3);
  expect(server.originalsAsked).toEqual([]);

  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  const serverCards = serverSection(page).getByRole("button", { name: /Server/ });
  await expect(serverCards).toHaveCount(1);

  await serverCards.first().click();

  await page.getByRole("button", { name: "Titel umbenennen" }).click();
  await page.getByRole("textbox", { name: "Titel" }).fill(SERVER_TITLE);
  const saved = page.waitForResponse(
    (response) => response.request().method() === "PUT" && SLIDESHOW_URL.test(response.url()),
  );
  await page.getByRole("textbox", { name: "Titel" }).press("Enter");
  await saved;
  await expect(page.getByRole("heading", { name: SERVER_TITLE })).toBeVisible();
  await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();
  expect(server.slideshows[0]?.revision).toBe(2);
  expect(server.slideshows[0]?.document.slideshow.title).toBe(SERVER_TITLE);

  // Opening the title slide stores it over the first picture, which the copy must carry over.
  const dialog = page.getByRole("dialog");
  const cardSaved = page.waitForResponse(
    (response) => response.request().method() === "PUT" && SLIDESHOW_URL.test(response.url()),
  );
  await page.getByRole("button", { name: "Titelbild", exact: true }).click();
  await dialog.getByRole("button", { name: "Titelbild hinzufügen" }).click();
  await cardSaved;
  await expect(dialog).toBeHidden();
  expect(server.slideshows[0]?.document.slideshow.openingCard?.background.kind).toBe("picture");

  await page.getByRole("button", { name: "Mehr" }).click();
  await page.getByRole("menuitem", { name: /Kopie auf diesem Gerät behalten/ }).click();
  originals.arm();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Herunterladen und behalten" })
    .click();
  await originals.firstHeld;
  const copyProgress = page
    .getByRole("status")
    .filter({ hasText: `„${SERVER_TITLE}“ wird kopiert` });
  await expect(copyProgress).toBeVisible();
  originals.release();
  // Bounded by the test's timeout only: the copy decodes each original on the device.
  await expect(
    page.getByRole("status").filter({ hasText: "Auf dieses Gerät kopiert" }),
  ).toBeVisible({ timeout: 0 });
  await expect(copyProgress).toHaveCount(0);

  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  // The copy is the card outside the server's section.
  await expect(serverSection(page).getByRole("button", SERVER_TITLE_CARD)).toHaveCount(1);
  await expect(page.getByRole("main").getByRole("button", SERVER_TITLE_CARD)).toHaveCount(2);
  await expect(page.getByText("Noch nichts auf diesem Gerät.")).toHaveCount(0);

  await page.reload();
  // The device's grid comes before the server's section.
  await page.getByRole("main").getByRole("button", SERVER_TITLE_CARD).first().click();
  await expectSlideshowScreen(page);
  await expect(page.getByRole("heading", { name: SERVER_TITLE })).toBeVisible();
  await expect(page.getByText(/Etwas ist schiefgegangen/)).toHaveCount(0);
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  // Back lands asynchronously (history.go); reloading before it would reopen the slideshow.
  await expect(serverSection(page).getByRole("button", SERVER_TITLE_CARD)).toBeVisible();

  const deleted = LIBRARY_PAGE.assets.items[2];
  if (deleted === undefined) throw new Error("the recorded page has three photos");
  server.goneFromImmich.add(deleted.id);
  await page.reload();
  await serverSection(page).getByRole("button", SERVER_TITLE_CARD).click();
  await expect(page.getByText("Nicht mehr in Immich", { exact: true })).toBeVisible();
  await expect(
    page.getByText("1 Bild ist nicht mehr in Immich. Es wird beim Abspielen übersprungen."),
  ).toBeVisible();
});

test("E2E-199 pictures picked in Immich open as a slideshow on the Glissando server without any further step", async ({
  page,
}) => {
  let jpeg: Uint8Array | null = null;
  const server = await fakeGlissandoServer(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  await openApp(page);
  const creating = await holdServerCreation(page);
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;

  await openImmichFromLibrary(page);
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await expect(page.getByRole("button", { name: "Neue Diashow" }).first()).toBeVisible();
  await expect(page.getByRole("tab", { name: "Alle Bilder" })).toHaveCount(0);

  await openImmichFromLibrary(page);
  await selectLibraryPhotos(page);
  creating.refuseNext();
  const confirm = page.getByRole("button", { name: "3 hinzufügen" });
  await confirm.click();
  await expect(page.getByRole("alert")).toContainText(
    "Die Diashow wurde nicht erstellt. Dein Glissando-Server antwortet nicht.",
  );
  await expect(page.getByRole("group", { name: "Auswahl" })).toContainText("3 gewählt");
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const size of NOTICE_SIZES) {
      await page.setViewportSize(size);
      await expectNoSidewaysOverflow(page, `${scheme} ${size.width}×${size.height}`);
    }
  }
  expect(server.slideshows).toEqual([]);

  const held = creating.holdNext();
  await page.getByRole("button", { name: "Erneut versuchen" }).click();
  await held.asked;
  await expect(confirm).toBeDisabled();
  await expect(confirm).toHaveAttribute("aria-busy", "true");
  // Back to the library while the creation runs: it goes on and lands on the shelf shown.
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await expect(serverSection(page)).toBeVisible();
  await expect(serverSection(page).getByRole("button", { name: /Server/ })).toHaveCount(0);
  held.release();
  await expect(page.getByText("Deine neue Diashow ist in der Bibliothek")).toBeVisible();
  await expect(serverSection(page).getByRole("button", { name: /Server/ })).toHaveCount(1);
  expect(server.slideshows).toHaveLength(1);
  expect(server.slideshows[0]?.document.slideshow.pictures).toHaveLength(3);
  expect(server.originalsAsked).toEqual([]);
  await page.getByRole("button", { name: "Öffnen", exact: true }).click();
  await expectSlideshowScreen(page);
});

test("E2E-155 a Glissando server that needs a newer app makes the app ask for an update and keeps the server shelf away", async ({
  page,
}) => {
  const server = await fakeGlissandoServer(page, () => new Uint8Array());
  server.discovery = { ...server.discovery, minClient: 99 };
  await openApp(page);

  await expect(
    page.getByText(
      "Bitte aktualisiere Glissando. Dein Glissando-Server braucht eine neuere Version.",
    ),
  ).toBeVisible();
  await expect(serverSection(page)).toHaveCount(0);
});
