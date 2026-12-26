import { TOUR_PICTURES } from "./kit.mjs";

const PHOTO = [3000, 2000];
/** The throwaway import: the pictures after the first two are held. */
const CUT_OFF = { count: 4, held: ["pic-3.jpg", "pic-4.jpg"] };

async function settings({ B, dialog, shot, scroll, closeDialog }) {
  await B("Settings").click();
  await dialog("Settings").waitFor();
  await shot("settings");
  await scroll();
  await shot("settings-scrolled");
  await closeDialog("Settings", "Close");
}

async function openFileError({ B, text, shot, chooseFiles }) {
  const notes = { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("no slideshow") };
  await chooseFiles(B("Open .glissando file"), [notes]);
  await text(/is not a Glissando slideshow/).waitFor();
  await shot("open-file-error");
  await B("Dismiss").click();
}

async function cutOffImport(kit) {
  const { B, page, dialog, text, tile, shot, holdReads, startNew } = kit;
  await holdReads(CUT_OFF.held);
  await B("New slideshow").first().click();
  await dialog("Where are the pictures?").waitFor();
  await shot("new-source");
  await B("Cancel").click();
  await startNew(CUT_OFF.count);
  await text(/^Bringing in your pictures · 2 of 4/).waitFor();
  await shot("new-bringing-in");
  await page.reload();
  await text(/did not make it in/).waitFor();
  await tile(2).waitFor();
  await shot("new-cut-off-notice");
  await B("Leave it").click();
  await B("More", { exact: true }).click();
  await page.getByRole("menuitem", { name: /^Delete slideshow/ }).click();
  await dialog(/^Delete/)
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await text("Slideshow deleted").waitFor();
}

async function create(kit) {
  const { text, shot, play, startNew, importDone, dismissToasts } = kit;
  await startNew(TOUR_PICTURES, PHOTO);
  await play().waitFor();
  await text(/^Slideshow ready/).waitFor();
  await shot("slideshow-created-toast");
  await importDone(TOUR_PICTURES);
  await dismissToasts();
  await shot("slideshow-top");
}

export async function tourStart(kit) {
  const { B, step, shot, scroll, home, onSlideshow, addOwnSong } = kit;
  await step("empty", async () => {
    await home("Pictures in, slideshow out.");
    await shot("empty");
  });
  await step("settings", () => settings(kit));
  await step("open-file-error", () => openFileError(kit));
  await step("cut-off-import", async () => {
    await home("Pictures in, slideshow out.");
    await cutOffImport(kit);
  });
  await step("create", async () => {
    await home("Pictures in, slideshow out.");
    await create(kit);
  });
  await onSlideshow("own-song", async () => {
    await addOwnSong();
    await shot("slideshow-own-song");
  });
  await onSlideshow("strip", async () => {
    await scroll();
    await shot("slideshow-strip");
  });
  await onSlideshow("more-settings", async () => {
    await B("More settings").click();
    await B(/^Portrait pictures/).waitFor();
    await shot("slideshow-more-settings");
  });
}
