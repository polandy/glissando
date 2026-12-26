import { BASE_URL } from "./matrix.mjs";
import { pictures, wav } from "./media.mjs";

export const TOUR_PICTURES = 30;
export const OWN_SONG = "Summer Wind.wav";
const IMPORT_TIMEOUT_MS = 90_000;

export function createKit(page, { step, shot }, size) {
  const B = (name, options = {}) => page.getByRole("button", { name, ...options });
  const dialog = (name) => page.getByRole("dialog", { name });
  const text = (value) => page.getByText(value).first();
  const tile = (n) => B(new RegExp(`^Picture ${n},`));
  const musicTile = () => B(/^Music/);
  const back = () => B("Back", { exact: true }).click();
  const play = () => B("Play", { exact: true }).first();
  const saved = () => page.locator('[data-testid="editing-screen"][aria-busy="false"]').waitFor();
  const gone = (locator, timeout) => locator.waitFor({ state: "hidden", timeout });

  async function scroll(top = false) {
    await page.evaluate((top) => {
      const scrollers = [...document.querySelectorAll("*")].filter(
        (e) =>
          e.scrollHeight > e.clientHeight + 20 &&
          (e === document.scrollingElement ||
            ["auto", "scroll"].includes(getComputedStyle(e).overflowY)),
      );
      for (const e of scrollers) e.scrollTop = top ? 0 : e.scrollTop + innerHeight * 0.8;
    }, top);
  }

  // Atomic, so a toast that times out meanwhile is no failure.
  const dismissToasts = () => B("Dismiss").evaluateAll((all) => all.forEach((e) => e.click()));

  async function chooseFiles(button, files) {
    const chooser = page.waitForEvent("filechooser");
    await button.click();
    await (await chooser).setFiles(files);
  }

  async function home(heading = "Your slideshows") {
    // A reload restores the open screen from history.state.
    await page.evaluate(() => globalThis.history.replaceState(null, ""));
    await page.goto(BASE_URL);
    await page.getByRole("heading", { name: heading }).waitFor();
  }

  /** Opens the tour's slideshow, the only one with this many pictures. */
  async function fresh() {
    await home();
    await B(new RegExp(`\\b${TOUR_PICTURES} pictures`)).click();
    await play().waitFor();
  }

  const onSlideshow = (name, fn) =>
    step(name, async () => {
      await fresh();
      await fn();
    });

  async function startNew(count, pictureSize) {
    const files = await pictures(page, count, 1, pictureSize);
    await B("New slideshow").first().click();
    await chooseFiles(B(/^On this device/), files);
  }

  /** Every picture is in and the automatic song has arrived. */
  async function importDone(count) {
    await tile(count).waitFor({ timeout: IMPORT_TIMEOUT_MS });
    await gone(text(/^Bringing in your pictures/), IMPORT_TIMEOUT_MS);
    await musicTile().filter({ hasText: "Chosen for you" }).waitFor({ timeout: IMPORT_TIMEOUT_MS });
    await saved();
  }

  async function openAddSong() {
    await B("Add a song").first().click();
    await dialog("Add a song").waitFor();
  }

  async function closeDialog(name, button = "Done") {
    await dialog(name).getByRole("button", { name: button, exact: true }).click();
    await gone(dialog(name));
  }

  async function addOwnSong() {
    await musicTile().click();
    await openAddSong();
    const files = [{ name: OWN_SONG, mimeType: "audio/wav", buffer: wav(40) }];
    await chooseFiles(B("Choose files"), files);
    await closeDialog("Add a song");
    await B(`Move ${OWN_SONG}`, { exact: true }).waitFor();
    await saved();
    await back();
    await play().waitFor();
  }

  /** Keeps `Blob.arrayBuffer` waiting, so an import or export stays running until released. */
  async function holdReads(fileNames) {
    await page.evaluate((names) => {
      const blob = globalThis.Blob.prototype;
      const { arrayBuffer: read, slice } = blob;
      const held = new WeakSet();
      const released = new Promise((resolve) => (globalThis.releaseReads = resolve));
      blob.slice = function (...range) {
        const part = slice.apply(this, range);
        if (names?.includes(this.name)) held.add(part);
        return part;
      };
      blob.arrayBuffer = async function () {
        if (!names || held.has(this)) await released;
        return read.call(this);
      };
    }, fileNames);
    return () => page.evaluate(() => globalThis.releaseReads());
  }

  return {
    page,
    size,
    step,
    shot,
    B,
    dialog,
    text,
    tile,
    musicTile,
    back,
    play,
    saved,
    gone,
    scroll,
    dismissToasts,
    chooseFiles,
    home,
    fresh,
    onSlideshow,
    startNew,
    importDone,
    openAddSong,
    closeDialog,
    addOwnSong,
    holdReads,
  };
}
