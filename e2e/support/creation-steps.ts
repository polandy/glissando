import { expect, type Locator, type Page } from "@playwright/test";
import type { TestFile } from "./media";

/** The creation steps' copy, per browser language a case runs in. */
const CREATION_COPY = {
  de: {
    newSlideshow: "Neue Diashow",
    choosePictures: "Bilder auswählen",
    picture: "Bild",
    pictures: "Bilder",
    next: "Weiter",
    musicHeading: "Welche Musik?",
    create: "Diashow erstellen",
    createWithoutMusic: "Ohne Musik erstellen",
    play: "Abspielen",
  },
  en: {
    newSlideshow: "New slideshow",
    choosePictures: "Choose pictures",
    picture: "picture",
    pictures: "pictures",
    next: "Next",
    musicHeading: "Which music?",
    create: "Create slideshow",
    createWithoutMusic: "Create without music",
    play: "Play",
  },
} as const;

export type CreationLanguage = keyof typeof CREATION_COPY;

/** Picks files the way a person does: the button opens the file chooser, which takes them. */
export async function chooseFiles(page: Page, button: Locator, files: TestFile[]): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await button.click();
  await (await chooser).setFiles(files);
}

export function openImport(page: Page, language: CreationLanguage = "de"): Promise<void> {
  const name = CREATION_COPY[language].newSlideshow;
  return page.getByRole("button", { name }).first().click();
}

/** Chooses `files` on the pictures step and waits until every picture is stored. */
export async function choosePictures(
  page: Page,
  files: TestFile[],
  storedCount: number,
  language: CreationLanguage = "de",
): Promise<void> {
  const copy = CREATION_COPY[language];
  await chooseFiles(page, page.getByRole("button", { name: copy.choosePictures }), files);
  // The bare count also names the queue row; only the settled summary goes on to the dates.
  const noun = storedCount === 1 ? copy.picture : copy.pictures;
  await expect(page.getByText(new RegExp(`^${storedCount} ${noun}\\s*·`))).toBeVisible();
}

/** Starts a new slideshow with `files` and goes on to its music step. */
export async function openMusicStep(
  page: Page,
  files: TestFile[],
  language: CreationLanguage = "de",
): Promise<void> {
  const copy = CREATION_COPY[language];
  await openImport(page, language);
  await choosePictures(page, files, files.length, language);
  await page.getByRole("button", { name: copy.next }).click();
  await expect(page.getByRole("heading", { name: copy.musicHeading })).toBeVisible();
  // Disabled while a song is being suggested: enabled, the step has settled.
  const settled = new RegExp(`^(${copy.create}|${copy.createWithoutMusic})$`);
  await expect(page.getByRole("button", { name: settled })).toBeEnabled();
}

/** The slideshow screen is shown, as right after creating a slideshow: its Play button is there. */
export async function expectSlideshowScreen(
  page: Page,
  language: CreationLanguage = "de",
): Promise<void> {
  const name = CREATION_COPY[language].play;
  await expect(page.getByRole("button", { name, exact: true }).first()).toBeVisible();
}

/** Ends the music step with the songs chosen there. */
export async function createFromMusicStep(
  page: Page,
  language: CreationLanguage = "de",
): Promise<void> {
  await page.getByRole("button", { name: CREATION_COPY[language].create }).click();
  await expectSlideshowScreen(page, language);
}

/** Ends the music step without music. */
export async function createWithoutMusic(
  page: Page,
  language: CreationLanguage = "de",
): Promise<void> {
  await page.getByRole("button", { name: CREATION_COPY[language].createWithoutMusic }).click();
  await expectSlideshowScreen(page, language);
}

/** Creates a slideshow of `files` without music; ends on the slideshow's screen. */
export async function createFromFiles(
  page: Page,
  files: TestFile[],
  language: CreationLanguage = "de",
): Promise<void> {
  await openMusicStep(page, files, language);
  await createWithoutMusic(page, language);
}

/** The screen is busy from an edit until stored; assert the edit's own result first. */
export async function editsStored(page: Page): Promise<void> {
  await expect(page.getByTestId("editing-screen")).toHaveAttribute("aria-busy", "false");
}
