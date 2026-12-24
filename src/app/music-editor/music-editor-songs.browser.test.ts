import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { SEQUENCE_BETWEEN_SONGS } from "../../library/own-music";
import { OWN_SECONDS_PICTURE_LENGTH } from "../../library/picture-length";
import {
  mountDetailed,
  mountEditor,
  slideshowOfSongs,
  song,
  text,
  unmountEditor,
} from "./music-editor-harness";
import { buttonNamed } from "../testing/by-role";

afterEach(() => unmountEditor());

/** Three minute-long songs, crossfading: they start at 0:00, 0:57 and 1:54. */
const THREE = [song("a", 60_000), song("b", 60_000), song("c", 60_000)];

const rows = (): string[] =>
  [...document.querySelectorAll(".song")].map(
    (row) => row.textContent?.replace(/\s+/g, " ").trim() ?? "",
  );
const grip = (name: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(`[aria-label="${name} verschieben"]`);
  if (found === null) throw new Error(`no grip for "${name}"`);
  return found;
};
describe("MusicEditorScreen, the playlist's songs", () => {
  it("lists the songs in order with their lengths and where each starts", () => {
    mountEditor(slideshowOfSongs(THREE));

    expect(rows()).toEqual([
      "1 a.mp3 1:00 Wird gemessen… ab 0:00",
      "2 b.mp3 1:00 Wird gemessen… ab 0:57",
      "3 c.mp3 1:00 Wird gemessen… ab 1:54",
    ]);
  });

  it("dims a song the slideshow never reaches as not reached", () => {
    mountEditor(slideshowOfSongs(THREE, { count: 4, pictureLength: OWN_SECONDS_PICTURE_LENGTH }));

    expect(rows()[1]).toBe("2 b.mp3 1:00 Wird gemessen… Nicht erreicht");
    expect(document.querySelectorAll(".song.unreached")).toHaveLength(2);
  });

  it("heads the waveform with the selected song's number and name, and selects by its row", () => {
    const { calls, set } = mountEditor(slideshowOfSongs(THREE));
    set({ selectedSongId: "b" });

    expect(text(".song-heading")).toBe("Song 2 · b.mp3");
    expect(document.querySelector(".song.selected")?.textContent).toContain("b.mp3");
    document.querySelectorAll<HTMLElement>(".song .pick")[2]?.click();

    expect(calls.selected).toEqual(["c"]);
  });

  it("moves a song with the arrow keys on its focused grip", () => {
    const { calls } = mountEditor(slideshowOfSongs(THREE));

    grip("b.mp3").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    grip("a.mp3").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));

    expect(calls.moves).toEqual(["b → 0"]);
  });

  it("drags a song by its grip onto another row", () => {
    const { calls } = mountEditor(slideshowOfSongs(THREE));
    const last = document.querySelectorAll(".song")[2]?.getBoundingClientRect();
    const from = grip("a.mp3").getBoundingClientRect();
    const at = (y: number) => ({ clientX: from.left, clientY: y, pointerId: 1, bubbles: true });

    grip("a.mp3").dispatchEvent(new PointerEvent("pointerdown", at(from.top + 2)));
    grip("a.mp3").dispatchEvent(new PointerEvent("pointermove", at((last?.top ?? 0) + 4)));
    flushSync();
    expect(document.querySelector(".song.drop")?.textContent).toContain("c.mp3");
    grip("a.mp3").dispatchEvent(new PointerEvent("pointerup", at((last?.top ?? 0) + 4)));

    expect(calls.moves).toEqual(["a → 2"]);
  });

  it("removes a song by its ×", () => {
    const { calls } = mountEditor(slideshowOfSongs(THREE));

    buttonNamed(document, "b.mp3 entfernen").click();

    expect(calls.removed).toEqual(["b"]);
  });

  it("adds every picked file as a song", () => {
    const { calls } = mountEditor(slideshowOfSongs(THREE));
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    const picked = new DataTransfer();
    picked.items.add(new File(["x"], "Low Tide.mp3"));
    picked.items.add(new File(["y"], "Paper Lanterns.m4a"));

    expect(input?.multiple).toBe(true);
    if (input !== null) {
      input.files = picked.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }

    expect(calls.added).toEqual(["Low Tide.mp3", "Paper Lanterns.m4a"]);
  });

  it("shows a song being converted and an unusable one, which its × dismisses", () => {
    const { calls, set } = mountEditor(slideshowOfSongs(THREE));
    set({
      pending: [
        { key: 1, kind: "converting", pickedName: "Lanterns.m4a", source: "alac", progress: 0.42 },
        { key: 2, kind: "unusable", pickedName: "Concert.wma", reason: "unreadable" },
      ],
    });

    expect(text(".row")).toContain("Lanterns.m4a Wird in FLAC umgewandelt · 42 %");
    expect(text(".row.failed")).toBe("Concert.wma Diese Datei lässt sich nicht verwenden");
    buttonNamed(document, "Concert.wma entfernen").click();

    expect(calls.dismissed).toEqual([2]);
  });
});

describe("MusicEditorScreen, songs over a limit", () => {
  it("names the limit a too-large and a too-long pending song is over", () => {
    const { set } = mountEditor(slideshowOfSongs(THREE));
    set({
      pending: [
        { key: 1, kind: "unusable", pickedName: "Huge.wav", reason: "tooLarge" },
        { key: 2, kind: "unusable", pickedName: "Mix.mp3", reason: "tooLong" },
      ],
    });

    const rows = [...document.querySelectorAll(".row.failed")].map((row) =>
      row.textContent?.trim(),
    );
    expect(rows).toEqual([
      expect.stringContaining("Huge.wav Diese Datei ist größer als 200\u00a0MB"),
      expect.stringContaining("Mix.mp3 Diese Datei ist länger als 20\u00a0Minuten"),
    ]);
  });
});

describe("MusicEditorScreen, between the songs", () => {
  it("offers the hand-over only with two songs or more", () => {
    mountEditor(slideshowOfSongs([song("a", 60_000)]));

    expect(text(".panel")).not.toContain("Zwischen den Songs");
    expect(text(".panel")).toContain("Bilddauer");
  });

  it("crossfades by default and stores one after another, and back", () => {
    const { calls, set } = mountEditor(slideshowOfSongs(THREE));

    expect(text(".panel")).toContain("Der nächste Song beginnt, während der vorige ausblendet.");
    buttonNamed(document, "Nacheinander").click();
    set({ slideshow: slideshowOfSongs(THREE, { betweenSongs: SEQUENCE_BETWEEN_SONGS }) });
    buttonNamed(document, "Überblenden").click();

    expect(calls.betweenSongs).toEqual([SEQUENCE_BETWEEN_SONGS, undefined]);
  });

  it("heads the panel's sections by the slideshow and the selected song", () => {
    const { set } = mountEditor(slideshowOfSongs(THREE));
    set({ selectedSongId: "c" });

    expect([...document.querySelectorAll(".panel .group-title")].map((e) => e.textContent)).toEqual(
      ["Diashow", "Song 3"],
    );
  });
});

describe("MusicEditorScreen, the playlist lane", () => {
  it("draws a block per song at its start, hatching the crossfades", () => {
    mountDetailed(slideshowOfSongs(THREE));

    const blocks = [...document.querySelectorAll<HTMLElement>(".playlist-lane .block")];
    expect(blocks.map((block) => block.textContent?.trim())).toEqual(["1", "2", "3"]);
    const lefts = blocks.map((block) => Number.parseFloat(block.style.left));
    [0, 32.7586, 65.5172].forEach((left, index) => expect(lefts[index]).toBeCloseTo(left, 3));
    expect(document.querySelectorAll(".playlist-lane .crossfade")).toHaveLength(2);
    expect(text(".lane-label")).toBe("Musik, 3 Songs · 2:54 Überblendungen schraffiert");
  });

  it("marks where the slideshow ends before the playlist", () => {
    mountEditor(slideshowOfSongs(THREE, { count: 4, pictureLength: OWN_SECONDS_PICTURE_LENGTH }));

    expect(document.querySelector(".playlist-lane .end")?.getAttribute("title")).toBe(
      "Die Diashow endet",
    );
    expect(text(".length-notice")).toContain("die Musik blendet am Ende aus");
  });
});

describe("MusicEditorScreen without music", () => {
  it("says there is no music yet and offers to add a song", () => {
    const { calls } = mountEditor(slideshowOfSongs([]));

    expect(text(".empty")).toContain("Noch keine Musik");
    expect(document.querySelector(".wave")).toBeNull();
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    const picked = new DataTransfer();
    picked.items.add(new File(["x"], "Low Tide.mp3"));
    if (input !== null) {
      input.files = picked.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }

    expect(buttonNamed(document, "Song hinzufügen")).toBeDefined();
    expect(calls.added).toEqual(["Low Tide.mp3"]);
  });
});

describe("MusicEditorScreen, the pictures under the selected song", () => {
  it("draws no pictures under a song the slideshow never reaches", () => {
    const { set } = mountDetailed(
      slideshowOfSongs(THREE, { count: 4, pictureLength: OWN_SECONDS_PICTURE_LENGTH }),
    );
    set({ selectedSongId: "c" });

    expect(text(".song-heading")).toBe("Song 3 · c.mp3");
    expect(document.querySelector(".wavebox .runs")).toBeNull();
  });

  it("runs the pictures under a song on into the next song, with no silence", () => {
    mountDetailed(
      slideshowOfSongs(THREE, { count: 30, pictureLength: OWN_SECONDS_PICTURE_LENGTH }),
    );

    expect(document.querySelector<HTMLElement>(".wavebox .runs")?.style.width).toContain("100%");
    expect(document.querySelector(".wavebox .over")).toBeNull();
  });
});

describe("MusicEditorScreen, a song Glissando chose", () => {
  const PHONE = { width: 320, height: 640 };
  const MIN_NAME_PX = 96;
  const CHOSEN = "Sommerwind am Strand";
  const suggested = () =>
    slideshowOfSongs([song(CHOSEN, 60_000, { sampleTrack: "calm", volumeDb: -6 })]);
  const inRows = (badge: string) =>
    [...document.querySelectorAll(".song")].filter((row) => row.textContent?.includes(badge));

  afterEach(() => document.documentElement.removeAttribute("data-theme"));

  it("marks the suggested song Für dich gewählt instead of Sample", () => {
    const { set } = mountEditor(suggested());
    expect(inRows("Sample")).toHaveLength(1);

    set({ songChosenForYou: true });

    expect(inRows("Für dich gewählt")).toHaveLength(1);
    expect(inRows("Sample")).toHaveLength(0);
  });

  it.each(["light", "dark"])("keeps the name readable beside the mark in %s", async (theme) => {
    await page.viewport(PHONE.width, PHONE.height);
    document.documentElement.setAttribute("data-theme", theme);
    const { set } = mountEditor(suggested());

    set({ songChosenForYou: true });

    await expect.element(page.getByText("Für dich gewählt").first()).toBeVisible();
    const name = page.getByText(`${CHOSEN}.mp3`, { exact: true }).first().element();
    expect(name.getBoundingClientRect().width).toBeGreaterThanOrEqual(MIN_NAME_PX);
    const root = document.documentElement;
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
  });
});
