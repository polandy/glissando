import { expect, type Locator, type Page } from "@playwright/test";
import type { TestFile } from "./media";

/** The creation steps' copy, per browser language a case runs in. */
const CREATION_COPY = {
  de: {
    newSlideshow: "Neue Diashow",
    sources: "Wo sind die Bilder?",
    device: /^Auf diesem Gerät/,
    ready: /^Diashow fertig/,
    comingIn: /^Deine Bilder kommen herein/,
    choosePictures: "Bilder auswählen",
    picture: "Bild",
    pictures: "Bilder",
    play: "Abspielen",
  },
  en: {
    newSlideshow: "New slideshow",
    sources: "Where are the pictures?",
    device: /^On this device/,
    ready: /^Slideshow ready/,
    comingIn: /^Bringing in your pictures/,
    choosePictures: "Choose pictures",
    picture: "picture",
    pictures: "pictures",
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

/** Opens "Where are the pictures?" from the library; the test engines can all pick a folder. */
export async function openSources(page: Page, language: CreationLanguage = "de"): Promise<Locator> {
  const { newSlideshow, sources } = CREATION_COPY[language];
  await page.getByRole("button", { name: newSlideshow }).first().click();
  const sheet = page.getByRole("dialog", { name: sources });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** Chooses `files` for a new slideshow and waits for its screen; the rest may still come in. */
export async function startFromFiles(
  page: Page,
  files: TestFile[],
  language: CreationLanguage = "de",
): Promise<void> {
  const sheet = await openSources(page, language);
  await chooseFiles(
    page,
    sheet.getByRole("button", { name: CREATION_COPY[language].device }),
    files,
  );
  await expectSlideshowScreen(page, language);
}

/** Chooses `files` in "Add pictures" and waits until every picture is stored. */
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

/** The slideshow screen is shown, as right after creating a slideshow: its Play button is there. */
export async function expectSlideshowScreen(
  page: Page,
  language: CreationLanguage = "de",
): Promise<void> {
  const name = CREATION_COPY[language].play;
  await expect(page.getByRole("button", { name, exact: true }).first()).toBeVisible();
}

/** Creates a slideshow of `files`; ends on its screen once every picture is in. */
export async function createFromFiles(
  page: Page,
  files: TestFile[],
  language: CreationLanguage = "de",
): Promise<void> {
  const { ready, comingIn } = CREATION_COPY[language];
  await startFromFiles(page, files, language);
  await expect(page.getByText(ready)).toBeVisible();
  // The toast of a slideshow made just before may still show; the banner is this one's own.
  await expect(page.getByText(comingIn)).toHaveCount(0);
}

/** The screen is busy from an edit until stored; assert the edit's own result first. */
export async function editsStored(page: Page): Promise<void> {
  await expect(page.getByTestId("editing-screen")).toHaveAttribute("aria-busy", "false");
}
