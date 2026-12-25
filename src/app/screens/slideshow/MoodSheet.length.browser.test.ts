import "../../../styles/tokens.css";
import "../../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import type { PictureLength } from "../../../library/picture-length";
import type { SlideshowMood } from "../../../library/slideshow-mood";
import type { StoredMusic, StoredSlideshow } from "../../../library/stored-slideshow";
import { setUp as setUpEditor } from "../../editing/editor-test-harness";
import { slideshowDetails } from "../../library-views/library-views";
import {
  cleanupMoodSheet,
  dialogEl,
  energySwitch,
  previewPorts,
  sentence,
  setUp,
  text,
  tile,
} from "./mood-sheet-browser-harness";

afterEach(() => {
  cleanupMoodSheet();
  document.documentElement.removeAttribute("data-theme");
});

// A generated 1×1 pixel: no real picture is used in this test (CLAUDE.md).
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const song = (durationMs: number): StoredMusic => ({
  id: "m1",
  fileName: "Sommer.mp3",
  durationMs,
  mimeType: "audio/mpeg",
});

const section = () => page.getByRole("region", { name: "Bilddauer" });
/** What the section says, without the unseen wordings that reserve its height. */
function sectionText(): string {
  const shown = section().element().cloneNode(true) as Element; // cast: a clone of an element
  shown.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  return text(shown);
}
const slider = () => page.getByRole("slider", { name: "Bilddauer" }).element() as HTMLInputElement;
const radio = (name: string | RegExp) =>
  section().getByRole("radio", { name }).element() as HTMLButtonElement;
const radios = () => section().getByRole("radio").elements();
const repeatButton = () =>
  section().getByRole("button", { name: "Musik wiederholen" }).element() as HTMLButtonElement;

function drag(seconds: number): void {
  const input = slider();
  input.value = String(seconds);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  flushSync();
}

function release(): void {
  slider().dispatchEvent(new Event("change", { bubbles: true }));
  flushSync();
}

const shownDetails = (stored: StoredSlideshow) => slideshowDetails(stored, () => PIXEL, "de-DE");

/** The sheet over a real editor of four pictures, with `music` or without. */
async function edited(mood: SlideshowMood | undefined, music: StoredMusic | null = null) {
  const context = await setUpEditor(["a", "b", "c", "d"], music);
  context.editor.mood.set(mood);
  const stored = () => context.editor.slideshow;
  const sheet = setUp(shownDetails(stored()), previewPorts(stored(), context.store));
  const show = () => {
    sheet.props.slideshow = shownDetails(stored());
    sheet.props.previewPorts = previewPorts(stored(), context.store);
    flushSync();
  };
  sheet.props.onMood = (chosen: SlideshowMood | undefined) => {
    context.editor.mood.set(chosen);
    show();
  };
  sheet.props.onSeconds = (seconds: number) => {
    context.editor.mood.setSeconds(seconds);
    show();
  };
  sheet.props.onPictureLength = (length: PictureLength | undefined) => {
    context.editor.mood.setPictureLength(length);
    show();
  };
  sheet.props.onRepeatMusic = () => {
    context.editor.repeatMusicToTheEnd();
    show();
  };
  show();
  const undo = () => {
    context.toaster.act();
    show();
  };
  return { ...context, sheet, stored, show, undo };
}

describe("MoodSheet, picture length", () => {
  it.each([
    ["calm", false, "etwa 7 s", 7],
    ["lively", false, "etwa 3 s", 3],
    [undefined, false, "etwa 5 s", 5],
    ["calm", true, "im Schnitt 7 s", 7],
  ] as const)(
    "shows the slider under every mood with the length in force (%s, energy %s)",
    async (mood, energyPacing, inForce, thumb) => {
      const { editor, show } = await edited(mood);
      editor.setEnergyPacing(energyPacing);
      show();

      expect(sectionText()).toContain(`Bilddauer ${inForce}`);
      expect(Number(slider().value)).toBe(thumb);
      expect([slider().min, slider().max, slider().step]).toEqual(["2", "15", "0.5"]);
      expect(text(section().element())).toContain("2 s 15 s");
      expect(sectionText()).toContain(`Ganze Diashow 0:${String(thumb * 4).padStart(2, "0")}`);
    },
  );

  it("a moved slider under Ruhig switches the mood off and Undo brings it back", async () => {
    const { stored, toaster, undo } = await edited("calm");
    const input = slider();

    drag(4);
    expect(slider()).toBe(input);
    expect(sectionText()).toContain("Bilddauer etwa 4 s");
    expect(sectionText()).toContain("Ganze Diashow 0:16");
    expect(sentence()).toContain("Jedes Bild bleibt etwa 4 s.");
    expect(stored().mood).toBe("calm");

    release();

    expect(stored()).not.toHaveProperty("mood");
    expect(stored()).not.toHaveProperty("transition");
    expect(stored()).toMatchObject({
      motion: "gentle",
      pictureLength: "seconds",
      secondsPerPicture: 4,
    });
    expect(tile("custom").getAttribute("aria-checked")).toBe("true");
    expect(toaster.current?.text).toBe(
      "Keine Stimmung ist an. Alles andere bleibt wie bei „Ruhig“.",
    );

    undo();

    expect(stored().mood).toBe("calm");
    expect(tile("calm").getAttribute("aria-checked")).toBe("true");
    expect(Number(slider().value)).toBe(7);
  });

  it("a release on the step where the drag began stores nothing", async () => {
    const { stored, toaster } = await edited("calm");

    drag(9);
    drag(7);
    release();

    expect(stored().mood).toBe("calm");
    expect(toaster.current).toBeNull();
    expect(sectionText()).toContain("Bilddauer etwa 7 s");
  });

  it("offers Musik füllen only with music", async () => {
    await edited(undefined);
    expect(sectionText()).toContain("Bilddauer etwa 5 s");
    expect(radios()).toEqual([]);
    cleanupMoodSheet();

    await edited(undefined, song(30_000));

    // Filling 30 s of music, four pictures stay 7,5 s each; the first choice keeps the stored 5 s.
    expect(radio("Musik füllen").getAttribute("aria-checked")).toBe("true");
    expect(radio("Je etwa 5 s").getAttribute("aria-checked")).toBe("false");
    expect(sectionText()).toContain("Bilddauer etwa 7,5 s");
    expect(Number(slider().value)).toBe(7.5);
    expect(sectionText()).toContain("Endet mit der Musik.");
  });

  it("a moved slider leaves Musik füllen", async () => {
    const { stored } = await edited(undefined, song(30_000));

    drag(6);
    release();

    expect(stored()).toMatchObject({ pictureLength: "seconds", secondsPerPicture: 6 });
    expect(radio("Je etwa 6 s").getAttribute("aria-checked")).toBe("true");
    expect(sectionText()).toContain("Die Musik blendet am Ende aus.");

    radio("Musik füllen").click();
    flushSync();

    expect(stored()).not.toHaveProperty("pictureLength");
    expect(stored().secondsPerPicture).toBe(6);
  });

  it("Musik füllen under Ruhig switches the mood off and keeps its transition and motion", async () => {
    const { stored, toaster } = await edited("calm", song(30_000));
    expect(radio("Je etwa 7 s").getAttribute("aria-checked")).toBe("true");

    radio("Musik füllen").click();
    flushSync();

    expect(stored()).not.toHaveProperty("mood");
    expect(stored()).not.toHaveProperty("pictureLength");
    expect(stored().motion).toBe("gentle");
    expect(toaster.current?.text).toBe(
      "Keine Stimmung ist an. Alles andere bleibt wie bei „Ruhig“.",
    );
  });

  it("says that pictures are shortened to the music and Musik wiederholen lifts it", async () => {
    const { stored, toaster, undo } = await edited(undefined, song(30_000));
    drag(10);
    release();

    expect(sectionText()).toContain(
      "Auf je 7,5 s gekürzt, damit die Bilder mit der Musik enden. Musik wiederholen",
    );
    repeatButton().click();
    flushSync();

    expect(stored().repeatMusic).toBe(true);
    expect(sectionText()).toContain("Die Musik wiederholt sich und blendet am Ende aus.");
    expect(sectionText()).toContain("Ganze Diashow ca. 0:40");
    expect(toaster.current?.text).toBe("Die Musik wiederholt sich bis zum Ende der Diashow.");

    undo();

    expect(stored()).not.toHaveProperty("repeatMusic");
  });

  it("nothing below moves while dragging or choosing another tile", async () => {
    const { sheet } = await edited("calm", song(30_000));
    const positions = (): number[] =>
      [energySwitch(), dialogEl()?.querySelector("footer")].map(
        (element) => element?.getBoundingClientRect().top ?? Number.NaN,
      );
    const before = positions();

    for (const seconds of [15, 2, 10, 7]) {
      drag(seconds);
      expect(positions()).toEqual(before);
    }
    release();
    expect(positions()).toEqual(before);
    for (const mood of ["lively", "calm"] as const) {
      sheet.props.onMood(mood);
      expect(positions()).toEqual(before);
    }
  });
});

describe.each([
  [320, 640, "light"],
  [320, 640, "dark"],
  [412, 915, "light"],
  [412, 915, "dark"],
  [744, 1133, "light"],
] as const)("MoodSheet's picture length at %i×%i, %s", (width, height, theme) => {
  it("scrolls nowhere sideways with the longest notice and its button", async () => {
    await page.viewport(width, height);
    document.documentElement.setAttribute("data-theme", theme);
    await edited(undefined, song(30_000));
    drag(15);
    release();

    expect(repeatButton()).toBeTruthy();
    const root = document.documentElement;
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    const dialog = dialogEl();
    expect(dialog?.scrollWidth).toBeLessThanOrEqual(dialog?.clientWidth ?? 0);
  });
});
