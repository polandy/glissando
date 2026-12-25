// Spec: docs/dev/library/SAMPLE_MUSIC.md
import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { GERMAN_BROWSER, picturesTakenOn } from "./support/app";
import { openMusicEditorAddSongDialog } from "./support/add-songs";
import { createFromFiles, openMusicStep } from "./support/creation-steps";
import { separatorRoom } from "../src/app/testing/separator-room";
import { openApp } from "./support/browser";

// German carries the longest moods ("Warm · harmonisch · melancholisch").
test.use(GERMAN_BROWSER);

// The reference phone (docs/dev/library/SAMPLE_MUSIC.md, "The grid").
const PHONE = { width: 412, height: 915 };
// The owner's laptop (MacBook Air), where a third of the panel made each cover far too large.
const LAPTOP = { width: 1470, height: 956 };
const PICTURE_DAYS = ["2025-07-12", "2025-07-14"] as const;
const SAMPLE_TRACK_COUNT = 9;
const DESKTOP_COLUMNS = 6;
// The sample-music base URL every build defaults to; no byte of it leaves the machine.
const SAMPLE_MUSIC_BASE_URL = "https://polandy.github.io/glissando-assets/music/";

/** Firefox rounds a wrapped text box's scroll size up by a pixel; a cut line is ~15 px. */
const SUBPIXEL_ROUNDING_PX = 1;

/** Whether `text` shows all of itself: nothing clipped, clamped or cut with an ellipsis. */
const showsInFull = (text: Locator): Promise<boolean> =>
  text.evaluate(
    (element, tolerance) =>
      element.scrollWidth <= element.clientWidth + tolerance &&
      element.scrollHeight <= element.clientHeight + tolerance,
    SUBPIXEL_ROUNDING_PX,
  );

async function overlaps(a: Locator, b: Locator): Promise<boolean> {
  const boxA = await a.boundingBox();
  const boxB = await b.boundingBox();
  if (boxA === null || boxB === null) throw new Error("a card part is not rendered");
  return (
    boxA.x < boxB.x + boxB.width &&
    boxB.x < boxA.x + boxA.width &&
    boxA.y < boxB.y + boxB.height &&
    boxB.y < boxA.y + boxA.height
  );
}

test.beforeEach(async ({ page }) => {
  await page.route(`${SAMPLE_MUSIC_BASE_URL}**`, (route: Route) => route.abort());
  await openApp(page, "/", { ownSampleMusicRoute: true });
  await page.setViewportSize(PHONE);
});

/** Opens the music editor's "Add a song" dialog, which shows all tracks unfolded. */
async function openAllSampleCards(page: Page): Promise<void> {
  await createFromFiles(page, await picturesTakenOn(page, PICTURE_DAYS));
  await openMusicEditorAddSongDialog(page);
}

/** Every sample track card of the Glissando-music block. */
function sampleCards(page: Page): Locator {
  return page.getByRole("region", { name: "Glissando-Musik" }).getByRole("listitem");
}

test("E2E-093 on a phone in German, every sample track's title and mood show in full below its cover, clear of play and +", async ({
  page,
}) => {
  await openAllSampleCards(page);
  await expect(page.getByTestId("sample-more")).toBeVisible();
  const cards = sampleCards(page);
  await expect(cards).toHaveCount(SAMPLE_TRACK_COUNT);

  for (const card of await cards.all()) {
    const title = card.getByTestId("sample-card-title");
    const mood = card.getByTestId("sample-card-mood");
    const cover = card.getByTestId("sample-card-cover");
    await expect(mood).not.toHaveText("");
    expect(await showsInFull(title), await title.innerText()).toBe(true);
    expect(await showsInFull(mood), await mood.innerText()).toBe(true);
    // The caption sits below the cover, so nothing on the cover can reach it.
    expect(await overlaps(cover, title), await title.innerText()).toBe(false);
    expect(await overlaps(cover, mood), await title.innerText()).toBe(false);
    for (const control of [
      card.getByRole("button", { name: /abspielen$/ }),
      card.getByRole("button", { name: /hinzufügen$/ }),
    ]) {
      await expect(control).toBeVisible();
      expect(await overlaps(control, title), await title.innerText()).toBe(false);
    }
  }
});

test("E2E-125 on a phone in German, every dot in a sample track's mood gets room around it and stays within the mood's width", async ({
  page,
}) => {
  await openAllSampleCards(page);
  const cards = sampleCards(page);
  await expect(cards).toHaveCount(SAMPLE_TRACK_COUNT);

  for (const card of await cards.all()) {
    const mood = card.getByTestId("sample-card-mood");
    const separators = mood.getByTestId("separator");
    await expect(separators.first()).toBeAttached();
    const label = await mood.innerText();
    const moodBox = await mood.boundingBox();
    if (moodBox === null) throw new Error("a mood is not rendered");
    for (const separator of await separators.all()) {
      expect(await separator.evaluate(separatorRoom), label).toBeGreaterThan(0);
      const box = await separator.boundingBox();
      if (box === null) throw new Error("a dot is not rendered");
      expect(box.x, label).toBeGreaterThanOrEqual(moodBox.x - SUBPIXEL_ROUNDING_PX);
      expect(box.x + box.width, label).toBeLessThanOrEqual(
        moodBox.x + moodBox.width + SUBPIXEL_ROUNDING_PX,
      );
    }
  }
});

test("E2E-127 on a laptop, the sample track covers stand in six columns", async ({ page }) => {
  await openMusicStep(page, await picturesTakenOn(page, PICTURE_DAYS));
  await page.setViewportSize(LAPTOP);
  await page.getByRole("button", { name: `Alle ${SAMPLE_TRACK_COUNT} zeigen` }).click();
  await expect(page.getByTestId("sample-more")).toBeVisible();
  const covers = sampleCards(page).getByTestId("sample-card-cover");
  await expect(covers).toHaveCount(SAMPLE_TRACK_COUNT);

  const boxes = await Promise.all((await covers.all()).map((cover) => cover.boundingBox()));
  const lefts = new Set(boxes.map((box) => box?.x));
  expect(lefts.size).toBe(DESKTOP_COLUMNS);
});
