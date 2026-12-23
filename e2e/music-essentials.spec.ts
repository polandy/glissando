// Spec: docs/dev/app/MUSIC_EDITOR.md
import { expect, type Page, test } from "@playwright/test";
import { GERMAN_BROWSER, createSlideshowWithSongs } from "./support/app";
import { openApp } from "./support/browser";
import { silentTrack } from "./support/media";
import { expectSongsMeasured, holdMeasuring, releaseMeasuring } from "./support/music-measuring";
import { expectNoSidewaysOverflow } from "./support/overflow";

/** The reference phone, a Pixel 9 Pro, in CSS pixels. */
const PHONE = { width: 412, height: 915 };
/** Where a row's badge can wrap onto a line of its own. */
const NARROW_WIDTHS = [320, 390];
const OVERFLOW_VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 1194, height: 834 },
];

test.use({ ...GERMAN_BROWSER, viewport: PHONE });

/** Creates a slideshow of three pictures and two songs and opens its music editor. */
async function openMusicOfTwoSongs(page: Page): Promise<void> {
  await openApp(page);
  await createSlideshowWithSongs(page, [
    silentTrack("Morgenlied.wav", 8),
    silentTrack("Abendlied.wav", 6),
  ]);
  await page.getByRole("button", { name: "Musik 2 Songs" }).click();
  // A song row shrinks once its loudness is measured, which moves everything below it.
  const badges = page.getByRole("list", { name: "Songs" }).getByTestId("volume-badge");
  await expect(badges).toHaveCount(2);
  await expect(badges.filter({ hasText: "Wird gemessen…" })).toHaveCount(0);
}

test("E2E-107 the music editor's Essentials on a phone show the songs, the music/pictures lane under them, then Repeat, with one Add a song and no waveform", async ({
  page,
}) => {
  const songs = page.getByRole("list", { name: "Songs" });
  const blocks = page.getByTestId("playlist-block");
  const repeat = page.getByRole("switch", { name: "Musik wiederholen" });
  const addSong = page.getByRole("button", { name: "Song hinzufügen" });
  await openMusicOfTwoSongs(page);

  await expect(songs.getByRole("listitem").filter({ hasText: "Morgenlied" })).toBeVisible();
  await expect(blocks).toHaveCount(2);
  await expect(repeat).toBeVisible();
  await expect(page.getByRole("switch", { name: "Details" })).not.toBeChecked();
  await expect(addSong).toHaveCount(1);
  await expect(page.getByRole("slider", { name: "Ende" })).toHaveCount(0);

  await expectSongsMeasured(page, 2);

  const boxes = await page.evaluate(() => {
    const edges = (selector: string) => {
      const element = document.querySelector(selector);
      if (element === null) throw new Error(`nothing matches ${selector}`);
      const { top, bottom } = element.getBoundingClientRect();
      return { top, bottom };
    };
    return {
      songs: edges("ol.songs"),
      lane: edges('[data-testid="playlist-timeline"]'),
      repeat: edges('[role="switch"][aria-label="Musik wiederholen"]'),
    };
  });
  expect(boxes.songs.bottom).toBeLessThanOrEqual(boxes.lane.top);
  expect(boxes.lane.bottom).toBeLessThanOrEqual(boxes.repeat.top);
});

test("E2E-168 a song row keeps its height when its measured volume arrives, and the music editor never scrolls sideways", async ({
  page,
}) => {
  const songs = page.getByRole("list", { name: "Songs" });
  const rows = songs.getByRole("listitem").filter({ hasText: "lied" });
  const heights = () =>
    rows.evaluateAll((list) => list.map((row) => row.getBoundingClientRect().height));
  await holdMeasuring(page);
  await openMusicOfTwoSongs(page);
  await expect(songs.getByText("Wird gemessen…")).toHaveCount(2);

  const measuring = new Map<number, number[]>();
  for (const width of NARROW_WIDTHS) {
    await page.setViewportSize({ width, height: PHONE.height });
    measuring.set(width, await heights());
  }
  await releaseMeasuring(page);
  await expectSongsMeasured(page, 2);

  for (const width of NARROW_WIDTHS) {
    await page.setViewportSize({ width, height: PHONE.height });
    expect(await heights(), `${width} px`).toEqual(measuring.get(width));
  }
  for (const { width, height } of OVERFLOW_VIEWPORTS) {
    await page.setViewportSize({ width, height });
    await expectNoSidewaysOverflow(page, `${width}x${height}`);
  }
});

test("E2E-108 an ⓘ button in the music editor opens its explanation and Esc closes it", async ({
  page,
}) => {
  const info = page.getByRole("button", { name: "Über Musik wiederholen" });
  const explanation = page.getByText(
    "Enden die Songs vor den Bildern, spielen sie wieder von vorn.",
  );
  await openMusicOfTwoSongs(page);
  await expect(info).toBeVisible();
  await expect(explanation).toBeHidden();

  await info.click();
  await expect(explanation).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(explanation).toBeHidden();
  await expect(info).toBeVisible();
});
