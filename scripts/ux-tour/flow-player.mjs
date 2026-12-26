import { TOUR_PICTURES } from "./kit.mjs";

async function openPlayer({ page, play }) {
  await play().click();
  const player = page.locator('[role="dialog"][aria-busy="false"], dialog[aria-busy="false"]');
  await player.waitFor();
  return player;
}

async function player(kit) {
  const { B, page, shot } = kit;
  const dialog = await openPlayer(kit);
  await shot("player-running");
  await page.keyboard.press("Space");
  await dialog.getByRole("button", { name: "Play", exact: true }).waitFor();
  await shot("player-paused");
  await B("Show or hide controls").click();
  // Hidden controls turn inert.
  await page
    .locator("[inert]")
    .filter({ has: B("Close (Esc)") })
    .waitFor({ state: "attached" });
  await shot("player-controls-hidden");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
}

async function playerEnd(kit) {
  const { page, text, shot } = kit;
  const dialog = await openPlayer(kit);
  const slider = page.getByRole("slider", { name: "Position in the slideshow" });
  await slider.evaluate((e) => {
    e.value = e.max;
    e.dispatchEvent(new Event("input", { bubbles: true }));
    e.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await text("The end").waitFor();
  await shot("player-end");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
}

async function deleteDialog({ B, page, dialog, shot, closeDialog }) {
  await B("More", { exact: true }).click();
  await page.getByRole("menuitem", { name: /^Delete slideshow/ }).click();
  await dialog(/^Delete/).waitFor();
  await shot("delete-confirm");
  await closeDialog(/^Delete/, "Keep");
}

async function withoutMusic(kit) {
  const { B, text, shot, scroll, musicTile, openAddSong, closeDialog, saved, back, play } = kit;
  await musicTile().click();
  await B(/^Remove .+/)
    .first()
    .click();
  await text("No music yet").waitFor();
  await saved();
  await shot("music-editor-no-music");
  await openAddSong();
  await shot("music-samples");
  // At 320 px the tile's "+" covers the middle of its play button, so tap the lower left.
  await B(/^Play .+/)
    .first()
    .click({ position: { x: 6, y: 26 } });
  await B(/^Pause .+/).waitFor();
  await shot("music-sample-tile-playing");
  await B(/^Add (?!a song)/)
    .first()
    .click();
  await B(/^Remove .+/)
    .first()
    .waitFor();
  await shot("music-sample-tile-added");
  await scroll();
  await shot("music-samples-scrolled");
  await closeDialog("Add a song");
  await back();
  await play().waitFor();
}

async function library(kit) {
  const { B, page, shot, scroll, home, startNew, importDone, dismissToasts, back, play } = kit;
  const another = async (count) => {
    await home();
    await startNew(count);
    await play().waitFor();
    await importDone(count);
    await dismissToasts();
  };
  await another(6);
  await withoutMusic(kit);
  await shot("slideshow-no-music");
  await another(5);
  await back();
  await page.getByRole("heading", { name: "Your slideshows" }).waitFor();
  await shot("start-library");
  await scroll();
  await shot("start-library-scrolled");
  await scroll(true);
  await B(/^Actions for/)
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Duplicate" }).waitFor();
  await shot("start-card-menu");
  await page.keyboard.press("Escape");
  await B(new RegExp(`\\b${TOUR_PICTURES} pictures`)).click();
  await play().waitFor();
  await shot("slideshow-reopened");
}

export async function tourPlayer(kit) {
  const { step, onSlideshow } = kit;
  await onSlideshow("player", () => player(kit));
  await onSlideshow("player-end", () => playerEnd(kit));
  await onSlideshow("delete", () => deleteDialog(kit));
  await step("library", () => library(kit));
}
