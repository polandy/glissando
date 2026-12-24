import { expect, test, type Page, type Route } from "@playwright/test";
import { chooseFiles, picturesTakenOn } from "./support/app";
import { openMusicStep, createFromMusicStep, createWithoutMusic } from "./support/creation-steps";
import { openApp } from "./support/browser";
import { silentTrack } from "./support/media";
import { expectSongsMeasured } from "./support/music-measuring";
import { storeSampleTrackOnDevice } from "./support/sample-track";

/** Node's Buffer, as route.fulfill's body takes it; see support/media.ts for why this is local. */
declare const Buffer: { from(text: string, encoding: "utf8"): Uint8Array };

// English matches the sample-music catalogue strings this case asserts.
test.use({ locale: "en-GB" });

// The import step's own phone screen (docs/dev/library/SAMPLE_MUSIC.md, "Where it shows").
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

async function openStepWithPictures(page: Page): Promise<void> {
  await openMusicStep(page, await picturesTakenOn(page, ["2025-07-12", "2025-07-14"]), "en");
}

test("E2E-075 the sample-music block offers 9 tracks behind Show all, and a failed download leaves its card offered again next to an own file", async ({
  page,
}) => {
  // The wrong bytes fail the suggested song too, so the step settles without one.
  await openStepWithPictures(page);
  const toggle = page.getByRole("button", { name: "Show all 9" });
  const soundtrack = page.getByRole("region", { name: "Music", exact: true });
  // The first three cards stay rendered; the six in ".more" are collapsed by the accordion's box.
  const sampleBlock = page.getByRole("region", { name: "Glissando music" });
  const topCards = sampleBlock.getByRole("list").first().getByRole("listitem");
  const more = page.getByTestId("sample-more");
  const restCards = more.getByRole("listitem");

  // On entry: three cards show, the rest fold away.
  await expect(topCards).toHaveCount(3);
  await expect(more).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("Your own music")).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose files" })).toBeVisible();

  // Show all 9 (3 always rendered + the 6 the now-visible block reveals), then fold back.
  await toggle.click();
  const toggleOpen = page.getByRole("button", { name: "Show fewer" });
  await expect(toggleOpen).toHaveAttribute("aria-expanded", "true");
  await expect(more).toBeVisible();
  await expect(restCards).toHaveCount(6);
  await toggleOpen.click();
  await expect(more).toBeHidden();

  // Adding a track downloads it; the wrong bytes routed above fail its size check.
  await page.getByRole("button", { name: `Add ${FIRST_TRACK_TITLE}` }).click();
  await expect(soundtrack.getByText(FIRST_TRACK_TITLE)).toBeVisible();
  await expect(soundtrack.getByText("Couldn't download this song")).toBeVisible();
  await expect(page.getByRole("button", { name: `Add ${FIRST_TRACK_TITLE}` })).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  // An own file joins the same Soundtrack list, independently of the failed sample row.
  await chooseFiles(page, page.getByRole("button", { name: "Choose files" }), [
    silentTrack("My Own Song.wav", 5),
  ]);
  await expect(soundtrack.getByText("My Own Song.wav", { exact: true })).toBeVisible();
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

  test("E2E-180 a new slideshow's music step opens with a song chosen, marked as chosen until the music is touched", async ({
    page,
  }) => {
    await storeSampleTrackOnDevice(page, SUGGESTED_TRACK_MEDIA_ID);
    await openMusicStep(page, await picturesTakenOn(page, ["2025-07-12", "2025-07-14"]));

    const soundtrack = page.getByRole("region", { name: "Musik", exact: true });
    await expect(soundtrack.getByText(`${SUGGESTED_TRACK_TITLE}.mp3`)).toBeVisible();
    await expect(
      page.getByRole("button", { name: `${SUGGESTED_TRACK_TITLE} entfernen`, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expectNoSidewaysScroll(page, "music step");

    await createFromMusicStep(page);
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
    await openStepWithPictures(page);
    await createWithoutMusic(page, "en");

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
