// Spec: docs/dev/library/SAMPLE_MUSIC.md
import { expect, test, type Page, type Route } from "@playwright/test";
import {
  chooseSongFiles,
  closeAddSongDialog,
  openAddSongDialog,
  openMusicEditorAddSongDialog,
} from "./support/add-songs";
import { choosePictures, expectSlideshowScreen, picturesTakenOn } from "./support/app";
import { createFromFiles } from "./support/creation-steps";
import { openApp } from "./support/browser";
import { fakeGlissandoServer } from "./support/fake-glissando-server";
import { pictureTakenOn, silentTrack } from "./support/media";
import { expectSongsMeasured } from "./support/music-measuring";
import { openPicturesStep } from "./support/new-slideshow";
import { storeSampleTrackOnDevice } from "./support/sample-track";

/** Node's Buffer, as route.fulfill's body takes it; see support/media.ts for why this is local. */
declare const Buffer: { from(text: string, encoding: "utf8"): Uint8Array };

// English matches the sample-music catalogue strings this case asserts.
test.use({ locale: "en-GB" });

// A phone screen (docs/dev/library/SAMPLE_MUSIC.md, "Where it shows").
const PHONE = { width: 412, height: 780 };

// Routed below, so no byte of the default sample-music URL leaves the machine.
const SAMPLE_MUSIC_BASE_URL = "https://polandy.github.io/glissando-assets/music/";
const FIRST_TRACK_TITLE = "Hold the Frame";

const SUGGESTED_TRACK_TITLE = "Before the World Awakens";
const SUGGESTED_TRACK_MEDIA_ID = "sample-before-the-world-awakens";

test.beforeEach(async ({ page }) => {
  // A few bytes per download, so the size check fails before the hash is checked.
  await page.route(`${SAMPLE_MUSIC_BASE_URL}**`, (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "audio/mpeg",
      body: Buffer.from("wrong bytes", "utf8"),
    }),
  );
  await openApp(page, "/", { ownSampleMusicRoute: true });
  await page.setViewportSize(PHONE);
});

/** The wrong bytes fail the suggested song too, so the slideshow starts without music. */
async function createWithTwoPictures(page: Page): Promise<void> {
  await createFromFiles(page, await picturesTakenOn(page, ["2025-07-12", "2025-07-14"]), "en");
}

test("E2E-075 the sample-music block opens with all 9 tracks and folds to 3, and a failed download leaves its card offered again next to an own file", async ({
  page,
}) => {
  await createWithTwoPictures(page);
  const dialog = await openMusicEditorAddSongDialog(page, "en");
  const sampleBlock = dialog.getByRole("region", { name: "Glissando music" });
  // The first three cards stay rendered; the six in "sample-more" are collapsed by the accordion's box.
  const topCards = sampleBlock.getByRole("list").first().getByRole("listitem");
  const more = sampleBlock.getByTestId("sample-more");
  const showFewer = sampleBlock.getByRole("button", { name: "Show fewer" });
  const showAll = sampleBlock.getByRole("button", { name: "Show all 9" });
  const addFirstTrack = sampleBlock.getByRole("button", { name: `Add ${FIRST_TRACK_TITLE}` });
  const songs = page.getByRole("list", { name: "Songs" });

  // On opening: every card shows. Folding leaves three, and "Show all 9" brings the rest back.
  await expect(showFewer).toHaveAttribute("aria-expanded", "true");
  await expect(topCards).toHaveCount(3);
  await expect(more).toBeVisible();
  await expect(more.getByRole("listitem")).toHaveCount(6);
  await showFewer.click();
  await expect(showAll).toHaveAttribute("aria-expanded", "false");
  await expect(topCards).toHaveCount(3);
  await expect(more).toBeHidden();
  await showAll.click();
  await expect(more).toBeVisible();
  await expect(dialog.getByText("Your own music")).toBeVisible();

  // Adding a track downloads it; the wrong bytes routed above fail its size check.
  await addFirstTrack.click();
  await closeAddSongDialog(dialog, "en");
  const failedDownload = songs.getByRole("listitem").filter({ hasText: FIRST_TRACK_TITLE });
  await expect(failedDownload).toContainText("Couldn't download this song");
  await openAddSongDialog(page, "en");
  await expect(addFirstTrack).toHaveAttribute("aria-pressed", "false");

  // An own file joins the same list, independently of the failed sample row.
  await chooseSongFiles(page, dialog, [silentTrack("My Own Song.wav", 5)], "en");
  await closeAddSongDialog(dialog, "en");
  await expect(
    songs.getByRole("button", { name: "Move My Own Song.wav", exact: true }),
  ).toBeVisible();
  await expect(failedDownload).toContainText("Couldn't download this song");
});

test.describe("in German", () => {
  test.use({ locale: "de-DE" });

  async function expectNoSidewaysScroll(page: Page, screen: string): Promise<void> {
    for (const viewport of [
      { width: 320, height: 640 },
      { width: 412, height: 915 },
    ]) {
      await page.setViewportSize(viewport);
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          ),
          `${screen}, ${viewport.width} px, ${colorScheme}`,
        ).toBe(true);
      }
    }
  }

  test("E2E-193 a slideshow made from Neue Diashow gets a song by itself, marked Für dich gewählt", async ({
    page,
  }) => {
    // Once the start screen shows, the app's own first clean-up is queued ahead of this track.
    await expect(page.getByRole("button", { name: "Neue Diashow" }).first()).toBeVisible();
    await storeSampleTrackOnDevice(page, SUGGESTED_TRACK_MEDIA_ID, { claimed: true });
    await createFromFiles(page, await picturesTakenOn(page, ["2025-07-12", "2025-07-14"]));

    const tile = page.getByRole("button", { name: /^Musik / });
    // The tile shortens a long file name in its middle.
    await expect(tile).toContainText(/Before the .*Awakens/);
    await expect(tile).toContainText("Für dich gewählt");
    await expectNoSidewaysScroll(page, "slideshow screen");

    await tile.click();
    const songs = page.getByRole("list", { name: "Songs" });
    await expect(songs.getByText(`${SUGGESTED_TRACK_TITLE}.mp3`)).toBeVisible();
    await expect(songs.getByText("Für dich gewählt")).toBeVisible();
    await expectSongsMeasured(page, 1);
  });

  test("E2E-194 with the sample-music address failing a new slideshow says a song is being chosen, then has no music and a working music editor", async ({
    page,
  }) => {
    const held = Promise.withResolvers<Route>();
    await page.route(`${SAMPLE_MUSIC_BASE_URL}**`, (route: Route) => held.resolve(route));
    await createFromFiles(page, await picturesTakenOn(page, ["2025-07-12", "2025-07-14"]));

    const tile = page.getByRole("button", { name: /^Musik / });
    await expect(tile).toContainText("Ein Song wird ausgesucht …");
    await expectNoSidewaysScroll(page, "slideshow screen, choosing");
    // On a phone's chip too: a summary that is only read out is one pixel wide.
    const summary = tile.getByText("Ein Song wird ausgesucht …");
    expect((await summary.boundingBox())?.width).toBeGreaterThan(1);

    await (await held.promise).abort();
    await expect(tile).toContainText("Musik hinzufügen");
    await tile.click();
    await expect(page.getByText("Noch keine Musik")).toBeVisible();
    const dialog = await openAddSongDialog(page, "de");
    await chooseSongFiles(page, dialog, [silentTrack("Mein Song.wav", 5)], "de");
    await closeAddSongDialog(dialog, "de");
    await expect(
      page.getByRole("list", { name: "Songs" }).getByText("Mein Song.wav"),
    ).toBeVisible();
    await expectSongsMeasured(page, 1);
  });

  test("E2E-180 the import wizard's music step opens with a song chosen, marked as chosen until the music is touched", async ({
    page,
  }) => {
    // Only Immich leads to the wizard; the case picks its pictures from this device there.
    const pictures = await picturesTakenOn(page, ["2025-07-12", "2025-07-14"]);
    const thumbnail = await pictureTakenOn(page, "immich.jpg", "2025-07-01", "#4db6ac");
    await fakeGlissandoServer(page, () => thumbnail.buffer);
    await page.reload();
    await openPicturesStep(page);
    await choosePictures(page, pictures, 2);
    await storeSampleTrackOnDevice(page, SUGGESTED_TRACK_MEDIA_ID);
    await page.getByRole("button", { name: "Weiter" }).click();

    const soundtrack = page.getByRole("region", { name: "Musik", exact: true });
    await expect(soundtrack.getByText(`${SUGGESTED_TRACK_TITLE}.mp3`)).toBeVisible();
    await expect(
      page.getByRole("button", { name: `${SUGGESTED_TRACK_TITLE} entfernen`, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expectNoSidewaysScroll(page, "music step");

    await page.getByRole("button", { name: "Diashow erstellen" }).click();
    await expectSlideshowScreen(page);
    const tile = page.getByRole("button", { name: /^Musik / });
    // The tile shortens a long file name in its middle.
    await expect(tile).toContainText(/Before the .*Awakens/);
    await expect(tile).toContainText("Für dich gewählt");
    await expectNoSidewaysScroll(page, "slideshow screen");
    // On a phone's chip too: a summary that is only read out is one pixel wide.
    expect((await tile.getByText("Für dich gewählt").boundingBox())?.width).toBeGreaterThan(1);

    await tile.click();
    const songs = page.getByRole("list", { name: "Songs" });
    await expect(songs.getByText("Für dich gewählt")).toBeVisible();
    await expectSongsMeasured(page, 1);
    await expectNoSidewaysScroll(page, "music editor");

    await songs.getByRole("button", { name: `${SUGGESTED_TRACK_TITLE}.mp3 entfernen` }).click();
    await page.getByRole("button", { name: "Rückgängig" }).click();
    await expect(songs.getByText(`${SUGGESTED_TRACK_TITLE}.mp3`)).toBeVisible();
    await expect(songs.getByText("Sample", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Zurück", exact: true }).click();

    await expect(tile).toContainText(/Before the .*Awakens/);
    await expect(tile).not.toContainText("Für dich gewählt");
  });
});

test.describe("on a phone, in the music editor's Add song sheet", () => {
  // A real tap must land on a card's + at about 85 px per card.
  const PHONE_TOUCH = { width: 390, height: 844 };
  test.use({ hasTouch: true, isMobile: true, viewport: PHONE_TOUCH });

  test.beforeEach(async ({ page }) => {
    // Narrower than the phone screen the file's own beforeEach sets.
    await page.setViewportSize(PHONE_TOUCH);
  });

  test("E2E-084 tapping a sample track's + adds it to a slideshow that started without music", async ({
    page,
  }) => {
    await createWithTwoPictures(page);

    await page.getByRole("button", { name: "Music None Add music" }).click();
    await expect(page.getByText("No music yet")).toBeVisible();

    await page.getByRole("button", { name: "Add a song" }).click();
    const addSongSheet = page.getByRole("dialog", { name: "Add a song" });
    await expect(addSongSheet).toBeVisible();

    // Unforced tap; "Remove" flips back fast, so the song joining the list is the stable signal.
    await addSongSheet.getByRole("button", { name: `Add ${FIRST_TRACK_TITLE}` }).tap();
    await addSongSheet.getByRole("button", { name: "Done" }).click();
    await expect(
      page.getByRole("list", { name: "Songs" }).getByText(FIRST_TRACK_TITLE),
    ).toBeVisible();
  });
});
