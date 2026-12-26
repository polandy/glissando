import { TOUR_PICTURES } from "./kit.mjs";

const PHONE_MAX_WIDTH = 719;
const ANALYSIS_TIMEOUT_MS = 90_000;

async function overlays({ B, page, dialog, text, shot, onSlideshow, closeDialog, back, saved }) {
  await onSlideshow("more", async () => {
    await B("More", { exact: true }).click();
    await page.getByRole("menuitem", { name: /^Faces and subjects/ }).waitFor();
    await shot("more-menu");
    await page.getByRole("menuitem", { name: /^Faces and subjects/ }).click();
    await text("All pictures looked at.").waitFor({ timeout: ANALYSIS_TIMEOUT_MS });
    await shot("faces-subjects");
    await closeDialog("Faces and subjects", "Close");
  });
  await onSlideshow("rename", async () => {
    await B("Rename title").click();
    const title = page.getByRole("textbox", { name: "Title" });
    await title.waitFor();
    await shot("rename-title");
    await title.fill("Summer in the hills");
    await title.press("Enter");
    await page.getByRole("heading", { name: "Summer in the hills" }).waitFor();
    await saved();
  });
  await onSlideshow("title-slide", async () => {
    await B("Title slide").click();
    await dialog("Title slide").waitFor();
    await shot("title-slide-editor");
    await page.keyboard.press("Escape");
    await dialog("Title slide").waitFor({ state: "hidden" });
  });
  await onSlideshow("add-pictures", async () => {
    await B("Add pictures").click();
    await page.getByRole("heading", { name: "Add pictures" }).waitFor();
    await shot("add-pictures");
    await back();
    await B("Add pictures").waitFor();
  });
}

async function selection({ B, page, tile, shot, dialog, onSlideshow, closeDialog }) {
  const toolbar = page.getByRole("toolbar", { name: "Selection" });
  await onSlideshow("select", async () => {
    await tile(3).click();
    await toolbar.waitFor();
    await shot("selection-bar");
  });
  await onSlideshow("select-several", async () => {
    await B("Select", { exact: true }).click();
    for (const n of [3, 4, 5]) await tile(n).click();
    await B("Remove 3 pictures").waitFor();
    await shot("selection-several");
  });
  await onSlideshow("viewer", async () => {
    await tile(3).click();
    await B("View full screen").click();
    await dialog(/^Picture from/).waitFor();
    await shot("viewer");
    const first = await dialog(/^Picture from/).getAttribute("aria-label");
    await B("Next picture").click();
    await page.waitForFunction(
      (label) => !document.querySelector(`[aria-label="${label}"]`),
      first,
    );
    await shot("viewer-next");
    await closeDialog(/^Picture from/, "Close");
  });
}

async function editor(kit) {
  const { B, page, size, tile, shot, onSlideshow, scroll, saved, back, play } = kit;
  await onSlideshow("editor", async () => {
    await tile(3).click();
    await B("Edit picture").click();
    const caption = page.getByRole("textbox", { name: "Caption" });
    await caption.waitFor();
    await shot("editor-frame");
    await scroll();
    await shot("editor-frame-scrolled");
    await scroll(true);
    if (size.width <= PHONE_MAX_WIDTH) {
      const views = page.getByRole("group", { name: "View" });
      await views.getByRole("button", { name: "Play", exact: true }).click();
      await shot("editor-play");
      await scroll();
      await shot("editor-play-scrolled");
      await scroll(true);
      await views.getByRole("button", { name: "Frame", exact: true }).click();
    }
    await caption.fill("Evening on the jetty");
    await B("Remove caption").waitFor();
    await saved();
    await shot("editor-caption");
    await back();
    await play().waitFor();
  });
}

async function toasts({ B, tile, text, shot, onSlideshow, saved, gone }) {
  await onSlideshow("remove", async () => {
    await tile(6).click();
    await B("Remove picture").click();
    await text("Picture removed").waitFor();
    await shot("picture-removed-toast");
    await B("Undo").click();
    await tile(TOUR_PICTURES).waitFor();
    await saved();
  });
  await onSlideshow("shuffle", async () => {
    await B("Shuffle").click();
    const toast = text(`${TOUR_PICTURES} pictures shuffled`);
    await toast.waitFor();
    await shot("shuffle-toast");
    await B("Undo").click();
    await gone(toast);
    await saved();
    await shot("shuffle-undone");
  });
}

export async function tourSlideshow(kit) {
  await overlays(kit);
  await selection(kit);
  await editor(kit);
  await toasts(kit);
}
