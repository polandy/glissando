import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import "../../styles/tokens.css";
import "../../styles/base.css";
import { OWN_SECONDS_PICTURE_LENGTH } from "../../library/picture-length";
import { buttonNamed } from "../testing/by-role";
import {
  detailsSwitch,
  handle,
  hiddenDetailsStore,
  mountEditor,
  slideshowOfSongs,
  slideshowWith,
  song,
  TRACK_MS,
  unmountEditor,
  xOf,
} from "./music-editor-harness";

afterEach(() => {
  unmountEditor();
  document.documentElement.removeAttribute("data-theme");
});

const TWO = [song("a", 60_000), song("b", 60_000)];
/** What only the Details show: the song's waveform and Listen buttons, its settings. */
const DETAILS_ONLY = [
  ".wavebox",
  ".listen",
  ".song-heading",
  '[aria-labelledby="music-excerpt"]',
  '[aria-labelledby="music-volume"]',
  '[aria-labelledby="music-picture-changes"]',
  '[aria-labelledby="music-fade-in"]',
  '[aria-labelledby="music-fade-out"]',
  '[aria-labelledby="music-between-songs"]',
];
const repeatSwitch = () =>
  document.querySelector<HTMLInputElement>('input[role="switch"][aria-label="Musik wiederholen"]');
const collapsed = (element: Element | null): string =>
  element?.textContent?.replace(/\s+/g, " ").trim() ?? "";
function lengthRow(): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find((button) =>
    collapsed(button).startsWith("Bilddauer"),
  );
  if (found === undefined) throw new Error("no picture length row");
  return found;
}
const openSheet = () => document.querySelector<HTMLDialogElement>("dialog[open]");
const slider = () => page.getByRole("slider", { name: "Bilddauer" }).element() as HTMLInputElement; // cast: a range input
function press(button: HTMLElement): void {
  button.click();
  flushSync();
}
const notice = () => document.querySelector<HTMLElement>(".length-notice");
const addButtons = () =>
  [...document.querySelectorAll("button")].filter((button) =>
    button.textContent?.includes("Song hinzufügen"),
  );

describe("MusicEditorScreen, the Essentials", () => {
  it("shows only the songs, the music/pictures lane, the picture length, repeat and the notice", () => {
    mountEditor(slideshowOfSongs(TWO), undefined, undefined, undefined, hiddenDetailsStore());

    expect(detailsSwitch()?.checked).toBe(false);
    expect(document.querySelectorAll(".songs .song")).toHaveLength(2);
    expect(document.querySelector(".playlist-timeline")).not.toBeNull();
    expect(lengthRow()).toBeDefined();
    expect(repeatSwitch()).not.toBeNull();
    expect(notice()).not.toBeNull();
    for (const selector of DETAILS_ONLY) {
      expect(document.querySelector(selector), selector).toBeNull();
    }
  });

  it("puts the music/pictures lane in the main column, under the songs", () => {
    mountEditor(slideshowOfSongs(TWO), undefined, undefined, undefined, hiddenDetailsStore());

    const songs = document.querySelector(".songs");
    const lane = document.querySelector(".playlist-timeline");
    expect(lane?.closest(".main-column")).not.toBeNull();
    expect(songs?.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      lane?.getBoundingClientRect().top ?? Number.NaN,
    );
  });

  it("adds the selected song and its settings, and Between songs, with Details on", () => {
    mountEditor(slideshowOfSongs(TWO), undefined, undefined, undefined, hiddenDetailsStore());

    detailsSwitch()?.click();
    flushSync();

    for (const selector of DETAILS_ONLY) {
      expect(document.querySelector(selector), selector).not.toBeNull();
    }
    expect(repeatSwitch()).not.toBeNull();
  });
});

describe("MusicEditorScreen, the picture length row", () => {
  it("shows the picture length in a row and keeps the notice below", () => {
    mountEditor(slideshowOfSongs(TWO, { count: 10, mood: "calm" }));

    expect(collapsed(lengthRow())).toBe("Bilddauer Etwa 7 s je Bild · unter „Stimmung“ einstellen");
    expect(collapsed(notice())).toContain("Diashow");
    expect(lengthRow().getBoundingClientRect().bottom).toBeLessThanOrEqual(
      notice()?.getBoundingClientRect().top ?? Number.NaN,
    );
  });

  it("shows the row below the empty state without music, and no notice", () => {
    mountEditor(slideshowOfSongs([], { mood: "calm" }));

    expect(collapsed(lengthRow())).toContain("Etwa 7 s je Bild");
    expect(document.querySelector(".empty")?.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      lengthRow().getBoundingClientRect().top,
    );
    expect(notice()).toBeNull();
  });

  it.each([
    ["with music", TWO],
    ["without music", []],
  ])(
    "the row opens the Mood sheet at the slider, and Fertig returns to the music editor with the focus on the row and the new length shown, %s",
    (_, songs) => {
      mountEditor(slideshowOfSongs(songs, { mood: "calm" }));

      press(lengthRow());

      expect(openSheet()?.getAttribute("aria-labelledby")).toBe("mood-title");
      expect(document.activeElement).toBe(slider());
      const section = page.getByRole("region", { name: "Bilddauer" }).element();
      expect(getComputedStyle(section).animationName).not.toBe("none");

      slider().value = "10";
      slider().dispatchEvent(new Event("input", { bubbles: true }));
      slider().dispatchEvent(new Event("change", { bubbles: true }));
      flushSync();
      press(buttonNamed(document, "Fertig"));

      expect(collapsed(lengthRow())).toContain("Etwa 10 s je Bild");
      expect(document.activeElement).toBe(lengthRow());
      expect(openSheet()).toBeNull();
    },
  );

  it("follows the excerpt while a handle is dragged, before anything is stored", () => {
    const { calls } = mountEditor(slideshowWith());
    expect(collapsed(lengthRow())).toContain("Etwa 8,5 s je Bild");
    const at = (ms: number) => ({ clientX: xOf(ms), clientY: 0, pointerId: 1, bubbles: true });

    handle("Ende").dispatchEvent(new PointerEvent("pointerdown", at(TRACK_MS)));
    window.dispatchEvent(new PointerEvent("pointermove", at(120_000)));
    flushSync();

    expect(collapsed(lengthRow())).toContain("Etwa 5 s je Bild");
    expect(calls.trims).toEqual([]);
    window.dispatchEvent(new PointerEvent("pointerup", at(120_000)));
    expect(calls.trims).toHaveLength(1);
  });

  it("a tap beside the sheet closes it with the focus back on the row", () => {
    mountEditor(slideshowOfSongs(TWO));
    press(lengthRow());

    openSheet()?.click();
    flushSync();

    expect(document.activeElement).toBe(lengthRow());
    expect(openSheet()).toBeNull();
  });

  it("Escape closes the sheet with the focus back on the row", () => {
    mountEditor(slideshowOfSongs(TWO));
    press(lengthRow());

    openSheet()?.dispatchEvent(new Event("cancel", { cancelable: true }));
    flushSync();

    expect(document.activeElement).toBe(lengthRow());
    expect(openSheet()).toBeNull();
  });

  it("keeps the sheet open when the first song arrives meanwhile", () => {
    const { set } = mountEditor(slideshowOfSongs([]));
    press(lengthRow());
    const opened = openSheet();
    expect(opened).not.toBeNull();

    set({ slideshow: slideshowOfSongs(TWO), selectedSongId: "a" });
    expect(document.querySelectorAll(".songs .song")).toHaveLength(2);
    expect(openSheet()).toBe(opened);

    press(buttonNamed(document, "Fertig"));
    expect(document.activeElement).toBe(lengthRow());
  });

  const SIZES = [
    { width: 320, height: 640 },
    { width: 412, height: 915 },
  ];
  it.each(
    SIZES.flatMap((size) =>
      ["light", "dark"].flatMap((theme) => [
        { ...size, theme, songs: TWO, music: "with music" },
        { ...size, theme, songs: [], music: "without music" },
      ]),
    ),
  )(
    "does not scroll sideways at $width px, $theme, $music",
    async ({ width, height, theme, songs }) => {
      await page.viewport(width, height);
      document.documentElement.setAttribute("data-theme", theme);
      mountEditor(slideshowOfSongs(songs));

      const root = document.documentElement;
      expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
      expect(lengthRow().getBoundingClientRect().right).toBeLessThanOrEqual(root.clientWidth);
      expect(lengthRow().scrollWidth).toBeLessThanOrEqual(lengthRow().clientWidth);
    },
  );
});

describe("MusicEditorScreen, one notice and one add control", () => {
  /** A 40 s song under 24 pictures of 5 s: the music ends well before the pictures. */
  const shortMusic = () =>
    slideshowOfSongs([song("a", 40_000)], {
      count: 24,
      pictureLength: OWN_SECONDS_PICTURE_LENGTH,
      secondsPerPicture: 5,
    });

  it("has exactly one Add a song control while the music ends before the pictures", () => {
    mountEditor(shortMusic(), undefined, undefined, undefined, hiddenDetailsStore());

    expect(notice()?.textContent).toContain("Die Musik endet");
    expect(addButtons()).toHaveLength(1);
    expect(document.querySelector(".songs")?.contains(addButtons()[0] ?? null)).toBe(true);
  });

  it("has exactly one Add a song control with Details on, too", () => {
    mountEditor(shortMusic());

    expect(notice()).not.toBeNull();
    expect(addButtons()).toHaveLength(1);
  });

  it("turns the repeat on from the notice's one link", () => {
    const { calls } = mountEditor(
      shortMusic(),
      undefined,
      undefined,
      undefined,
      hiddenDetailsStore(),
    );

    const link = [...(notice()?.querySelectorAll("button") ?? [])];
    expect(link.map((button) => button.textContent?.trim())).toEqual(["Musik wiederholen"]);
    link[0]?.click();

    expect(calls.repeatMusic).toEqual([true]);
  });
});

describe("MusicEditorScreen, the Essentials on a phone", () => {
  const PHONE = { width: 390, height: 844 };
  const SCREENS = 2;

  it("fits two songs in at most two screens", async () => {
    await page.viewport(PHONE.width, PHONE.height);
    mountEditor(slideshowOfSongs(TWO), undefined, undefined, undefined, hiddenDetailsStore());

    const screen = document.querySelector<HTMLElement>(".screen");
    expect(screen?.scrollHeight).toBeLessThanOrEqual(SCREENS * PHONE.height);
  });

  it("puts the music/pictures lane between the songs and the picture length", async () => {
    await page.viewport(PHONE.width, PHONE.height);
    mountEditor(slideshowOfSongs(TWO), undefined, undefined, undefined, hiddenDetailsStore());

    const songs = document.querySelector(".songs");
    const lane = document.querySelector(".playlist-timeline");
    expect(songs?.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      lane?.getBoundingClientRect().top ?? Number.NaN,
    );
    expect(lane?.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      lengthRow().getBoundingClientRect().top,
    );
  });
});
