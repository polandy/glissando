import { expect, type Locator, type Page } from "@playwright/test";
import type { ExifGps } from "../../src/import/exif-gps";
import { addSongsInMusicEditor } from "./add-songs";
import {
  chooseFiles,
  choosePictures,
  createFromFiles,
  editsStored,
  expectSlideshowScreen,
} from "./creation-steps";
import { pictureTakenOnAt } from "./gps-media";
import { pictureTakenOn, type TestFile } from "./media";

/** A German browser, so the copy a case asserts is the German catalogue's. */
export const GERMAN_BROWSER = { locale: "de-DE" } as const;

export { chooseFiles, choosePictures, editsStored, expectSlideshowScreen };

const PICTURE_COLOURS = ["#ff8a65", "#4db6ac", "#ffd54f", "#9575cd"] as const;

/** One JPEG per capture day, named after its position in `days`. */
export async function picturesTakenOn(page: Page, days: readonly string[]): Promise<TestFile[]> {
  return Promise.all(
    days.map((day, index) =>
      pictureTakenOn(
        page,
        `picture-${index + 1}.jpg`,
        day,
        PICTURE_COLOURS[index % PICTURE_COLOURS.length] ?? "#000000",
      ),
    ),
  );
}

/** One picture taken on `visit.day` at `visit.place`'s GPS coordinate, for a trip chapter to key off. */
export interface PlaceVisit {
  readonly day: string;
  readonly place: ExifGps;
}

/** One JPEG per `visits` entry, each carrying its day and GPS coordinate (TRIP_CHAPTERS.md, Rule B). */
export async function picturesTakenAt(
  page: Page,
  visits: readonly PlaceVisit[],
): Promise<TestFile[]> {
  return Promise.all(
    visits.map((visit, index) =>
      pictureTakenOnAt(
        page,
        `picture-${index + 1}.jpg`,
        visit.day,
        PICTURE_COLOURS[index % PICTURE_COLOURS.length] ?? "#000000",
        visit.place,
      ),
    ),
  );
}

/** The value a description list gives `term` (a <dt> and the <dd> after it). */
export function definitionOf(scope: Page | Locator, term: string): Locator {
  return scope.locator(`dt:text-is(${JSON.stringify(term)}) + dd`);
}

/** Opens the Mood sheet by the slideshow screen's "Stimmung" tile. */
async function openMoodSheet(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: /^Stimmung/ }).click();
  return page.getByRole("dialog", { name: "Stimmung" });
}

async function closeMoodSheet(sheet: Locator): Promise<void> {
  await sheet.getByRole("button", { name: "Fertig" }).click();
  await expect(sheet).toBeHidden();
}

/** Sets `secondsPerPicture` with the Mood sheet's slider, off any mood so its own motion plays. */
async function setPictureLengthWithoutMusic(page: Page, secondsPerPicture: number): Promise<void> {
  const sheet = await openMoodSheet(page);
  await sheet.getByRole("radio", { name: "Keine Stimmung" }).click();
  const slider = sheet.getByRole("slider", { name: "Bilddauer" });
  await slider.fill(String(secondsPerPicture));
  await expect(slider).toHaveValue(String(secondsPerPicture));
  await closeMoodSheet(sheet);
  await editsStored(page);
}

/** Imports `files` without music, left on Calm (ADR-0050); sets `secondsPerPicture` after. */
export async function createSlideshowFromFiles(
  page: Page,
  files: TestFile[],
  secondsPerPicture?: number,
): Promise<void> {
  await createFromFiles(page, files);
  if (secondsPerPicture !== undefined) {
    await setPictureLengthWithoutMusic(page, secondsPerPicture);
  }
}

/** Imports pictures taken on `days` without music, left on Calm; see `createSlideshowFromFiles`. */
export async function createSlideshow(
  page: Page,
  days: readonly string[],
  secondsPerPicture?: number,
): Promise<void> {
  await createSlideshowFromFiles(page, await picturesTakenOn(page, days), secondsPerPicture);
}

/** The picture editor's caption field. */
export function captionField(page: Page): Locator {
  return page.getByRole("textbox", { name: "Bildtitel" });
}

/** The bar offering actions on the current selection (Edit, Insert chapter, Remove, Done). */
export function selectionBar(page: Page): Locator {
  return page.getByRole("toolbar", { name: "Auswahl" });
}

/** Opens the picture editor of the picture whose tile is named `tile`; none may be selected. */
export async function editPicture(page: Page, tile: string): Promise<void> {
  const tileButton = page.getByRole("button", { name: tile, exact: true });
  await expect(tileButton).toHaveAttribute("aria-pressed", "false");
  await tileButton.click();
  await expect(tileButton).toHaveAttribute("aria-pressed", "true");
  await selectionBar(page).getByRole("button", { name: "Bearbeiten" }).click();
  await expect(captionField(page)).toBeVisible();
}

/** Goes back from the picture editor and ends the selection, so `editPicture` starts clean. */
export async function leaveEditor(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await selectionBar(page).getByRole("button", { name: "Fertig" }).click();
  await expect(selectionBar(page)).toBeHidden();
}

/** Gives the picture whose tile is named `tile` a caption, stores it and goes back. */
export async function captionPicture(page: Page, tile: string, caption: string): Promise<void> {
  await editPicture(page, tile);
  await captionField(page).fill(caption);
  await expect(captionField(page)).toHaveValue(caption);
  await editsStored(page);
  await leaveEditor(page);
}

/** Switches to Custom so the slideshow's own pacing applies, not a mood's (ADR-0045). */
export async function chooseCustomMood(page: Page): Promise<void> {
  const sheet = await openMoodSheet(page);
  await sheet.getByRole("radio", { name: "Keine Stimmung" }).click();
  await closeMoodSheet(sheet);
}

/** The capture days a slideshow with music imports unless told otherwise. */
const THREE_JULY_DAYS = ["2025-07-12", "2025-07-14", "2025-07-20"] as const;

/** Creates from `files`, then adds `tracks` as the music's songs, in this order; left on Calm. */
export async function createSlideshowFromFilesWithSongs(
  page: Page,
  files: TestFile[],
  tracks: readonly TestFile[],
): Promise<void> {
  await createSlideshowFromFiles(page, files);
  await addSongsInMusicEditor(page, tracks);
}

/** `createSlideshowFromFilesWithSongs` with one picture per capture day in `days`. */
export async function createSlideshowWithSongs(
  page: Page,
  tracks: readonly TestFile[],
  days: readonly string[] = THREE_JULY_DAYS,
): Promise<void> {
  await createSlideshowFromFilesWithSongs(page, await picturesTakenOn(page, days), tracks);
}

/** Creates with `track`, left on Calm (ADR-0050); `fill` leaves the mood to fill the music. */
export async function createSlideshowWithMusic(
  page: Page,
  track: TestFile,
  { days, fill = false }: { days?: readonly string[]; fill?: boolean } = {},
): Promise<void> {
  await createSlideshowWithSongs(page, [track], days);
  if (fill) {
    const sheet = await openMoodSheet(page);
    const fillRadio = sheet.getByRole("radio", { name: "Musik füllen" });
    await fillRadio.click();
    await expect(fillRadio).toHaveAttribute("aria-checked", "true");
    await closeMoodSheet(sheet);
    await editsStored(page);
  }
}
