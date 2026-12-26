import { OWN_SONG } from "./kit.mjs";

const EXPORT_TIMEOUT_MS = 180_000;

async function scrolled({ shot, scroll }, name, screens) {
  await shot(name);
  for (let screen = 2; screen <= screens; screen++) {
    await scroll();
    await shot(`${name}-${screen}`);
  }
  await scroll(true);
}

async function music(kit) {
  const { B, page, shot, musicTile, openAddSong, closeDialog } = kit;
  await musicTile().click();
  await B(`Move ${OWN_SONG}`, { exact: true }).waitFor();
  await scrolled(kit, "music-editor-essentials", 3);
  const details = page.getByRole("switch", { name: "Details" });
  // The switch's own input is covered by its painted track.
  await details.evaluate((e) => e.click());
  await page.getByRole("switch", { name: "Details", checked: true }).waitFor();
  await scrolled(kit, "music-editor-details", 4);
  await openAddSong();
  await shot("music-add-song");
  await closeDialog("Add a song");
}

async function mood({ B, page, dialog, shot, scroll, closeDialog }) {
  await B(/^Mood/).click();
  await dialog("Mood").waitFor();
  await shot("mood-sheet");
  for (const [radio, name] of [
    [/^Lively/, "mood-lively"],
    [/^No mood/, "mood-none"],
  ]) {
    await page.getByRole("radio", { name: radio }).click();
    await page.getByRole("radio", { name: radio, checked: true }).waitFor();
    await shot(name);
  }
  await B(/^Transitions and motion/).click();
  await page.getByRole("radiogroup", { name: "Transitions" }).waitFor();
  await scroll();
  await shot("mood-transitions");
  await closeDialog("Mood");
}

async function look({ B, page, dialog, shot, closeDialog }) {
  await B(/^Look/).click();
  await dialog("Look").waitFor();
  await shot("look-sheet");
  await page.getByRole("radio", { name: "Film" }).click();
  await page.getByRole("radio", { name: "Film", checked: true }).waitFor();
  await shot("look-film");
  await closeDialog("Look");
}

async function portrait({ B, page, dialog, shot, closeDialog }) {
  // The fold stays as it was last left.
  const folded = page.getByRole("button", { name: "More settings", expanded: false });
  if (await folded.count()) await folded.click();
  await B(/^Portrait pictures/).click();
  await dialog("Portrait pictures").waitFor();
  await shot("portrait-pictures");
  await closeDialog("Portrait pictures");
}

async function openShare({ B, dialog }, row) {
  await B("Share", { exact: true }).click();
  await dialog("Share").waitFor();
  if (row) await B(new RegExp(`^${row}`)).click();
}

async function shareVideo(kit) {
  const { B, text, shot, holdReads } = kit;
  await openShare(kit, "Send a video");
  await B("Create video").waitFor();
  await shot("share-video");
  await holdReads();
  await B("Create video").click();
  await text("Creating the video").waitFor();
  await shot("share-video-working");
  // The header's close button and the footer's both cancel.
  await B("Cancel", { exact: true }).last().click();
}

async function shareWebPage(kit) {
  const { B, text, shot, holdReads } = kit;
  await openShare(kit, "Save as a web page");
  await B("Create web page").waitFor();
  await shot("share-web-page");
  const release = await holdReads();
  await B("Create web page").click();
  await text("Creating the web page").waitFor();
  await shot("share-web-page-working");
  await release();
  await text("The web page is ready").waitFor({ timeout: EXPORT_TIMEOUT_MS });
  await shot("share-web-page-done");
}

async function shareFile(kit) {
  const { B, text, shot } = kit;
  await openShare(kit, "Save the whole slideshow");
  await B("Save file").waitFor();
  await shot("share-glissando-file");
  await B("Save file").click();
  await text("Saved to Downloads.").waitFor({ timeout: EXPORT_TIMEOUT_MS });
  await shot("share-glissando-file-done");
}

export async function tourEditors(kit) {
  const { shot, onSlideshow, closeDialog } = kit;
  await onSlideshow("music", () => music(kit));
  await onSlideshow("mood", () => mood(kit));
  await onSlideshow("look", () => look(kit));
  await onSlideshow("portrait-pictures", () => portrait(kit));
  await onSlideshow("share-list", async () => {
    await openShare(kit);
    await shot("share-list");
    await closeDialog("Share", "Close");
  });
  await onSlideshow("share-video", () => shareVideo(kit));
  await onSlideshow("share-web-page", () => shareWebPage(kit));
  await onSlideshow("share-file", () => shareFile(kit));
}
