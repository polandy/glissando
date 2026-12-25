import { expect, type Locator, type Page } from "@playwright/test";
import {
  chooseFiles,
  editsStored,
  expectSlideshowScreen,
  type CreationLanguage,
} from "./creation-steps";
import type { TestFile } from "./media";

/** The music editor's copy, per browser language a case runs in. */
const MUSIC_EDITOR_COPY = {
  de: {
    musicTile: /^Musik/,
    addSong: "Song hinzufügen",
    chooseFiles: "Dateien wählen",
    done: "Fertig",
    moveSong: (name: string) => `${name} verschieben`,
    back: "Zurück",
  },
  en: {
    musicTile: /^Music/,
    addSong: "Add a song",
    chooseFiles: "Choose files",
    done: "Done",
    moveSong: (name: string) => `Move ${name}`,
    back: "Back",
  },
} as const;

/** Opens the "Add a song" dialog from the music editor. */
export async function openAddSongDialog(
  page: Page,
  language: CreationLanguage = "de",
): Promise<Locator> {
  const name = MUSIC_EDITOR_COPY[language].addSong;
  await page.getByRole("button", { name }).click();
  const dialog = page.getByRole("dialog", { name });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Opens the music editor from the slideshow's screen, and its "Add a song" dialog. */
export async function openMusicEditorAddSongDialog(
  page: Page,
  language: CreationLanguage = "de",
): Promise<Locator> {
  await page.getByRole("button", { name: MUSIC_EDITOR_COPY[language].musicTile }).click();
  return openAddSongDialog(page, language);
}

/** Closes the "Add a song" dialog, which makes the page behind it reachable again. */
export async function closeAddSongDialog(
  dialog: Locator,
  language: CreationLanguage = "de",
): Promise<void> {
  await dialog.getByRole("button", { name: MUSIC_EDITOR_COPY[language].done }).click();
  await expect(dialog).toBeHidden();
}

/** Picks `files` with the "Add a song" dialog's own-music button. */
export function chooseSongFiles(
  page: Page,
  dialog: Locator,
  files: readonly TestFile[],
  language: CreationLanguage = "de",
): Promise<void> {
  const name = MUSIC_EDITOR_COPY[language].chooseFiles;
  return chooseFiles(page, dialog.getByRole("button", { name }), [...files]);
}

/** Adds `files` as songs, in this order; starts and ends on the slideshow's screen. */
export async function addSongsInMusicEditor(
  page: Page,
  files: readonly TestFile[],
  language: CreationLanguage = "de",
): Promise<void> {
  const copy = MUSIC_EDITOR_COPY[language];
  const dialog = await openMusicEditorAddSongDialog(page, language);
  await chooseSongFiles(page, dialog, files, language);
  await closeAddSongDialog(dialog, language);
  for (const { name } of files) {
    // A song still being read has a row of the same name, but no grip.
    await expect(
      page.getByRole("button", { name: copy.moveSong(name), exact: true }),
    ).toBeVisible();
  }
  await editsStored(page);
  await page.getByRole("button", { name: copy.back, exact: true }).click();
  await expectSlideshowScreen(page, language);
}
