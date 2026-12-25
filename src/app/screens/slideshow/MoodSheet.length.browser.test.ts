import "../../../styles/tokens.css";
import "../../../styles/base.css";
import { flushSync, tick } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
  cleanupMoodSheet,
  dialogEl,
  energySwitch,
  sentence,
  text,
  tile,
} from "./mood-sheet-browser-harness";
import {
  drag,
  edited,
  radio,
  radios,
  release,
  repeatButton,
  section,
  sectionText,
  slider,
  song,
} from "../../testing/mood-length-sheet";

afterEach(() => {
  cleanupMoodSheet();
  document.documentElement.removeAttribute("data-theme");
});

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

  it("a drag back to its start without a release does not swallow a later release there", async () => {
    const { sheet, stored } = await edited(undefined);
    drag(8);
    drag(5);
    sheet.props.onMood("calm");
    expect(Number(slider().value)).toBe(7);

    drag(5);
    expect(sentence()).toContain("Jedes Bild bleibt etwa 5 s.");
    release();

    expect(stored()).not.toHaveProperty("mood");
    expect(stored()).toMatchObject({ pictureLength: "seconds", secondsPerPicture: 5 });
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

  it("Je etwa … after Musik füllen stores the seconds mode", async () => {
    const { stored, toaster } = await edited(undefined, song(30_000));

    radio("Je etwa 5 s").click();
    flushSync();

    expect(stored()).toMatchObject({ pictureLength: "seconds", secondsPerPicture: 5 });
    expect(radio("Je etwa 5 s").getAttribute("aria-checked")).toBe("true");
    expect(sectionText()).toContain("Bilddauer etwa 5 s");
    expect(toaster.current).toBeNull();
  });

  it("Je etwa … under Ruhig keeps the mood and stores nothing", async () => {
    const { stored, toaster } = await edited("calm", song(30_000));
    const before = stored();

    radio("Je etwa 7 s").click();
    flushSync();

    expect(stored()).toBe(before);
    expect(stored().mood).toBe("calm");
    expect(tile("calm").getAttribute("aria-checked")).toBe("true");
    expect(toaster.current).toBeNull();
  });

  it("arrow keys keep stepping the slider while the pictures fill or are fitted to the music", async () => {
    const { stored } = await edited(undefined, song(30_000));
    expect(Number(slider().value)).toBe(7.5);
    slider().focus();

    await userEvent.keyboard("{ArrowRight}");
    await tick();
    expect(stored()).toMatchObject({ pictureLength: "seconds", secondsPerPicture: 8 });
    expect(sectionText()).toContain("Auf je 7,5 s gekürzt");
    expect(Number(slider().value)).toBe(8);

    await userEvent.keyboard("{ArrowRight}");
    await tick();
    expect(stored().secondsPerPicture).toBe(8.5);
    expect(Number(slider().value)).toBe(8.5);
    expect(sectionText()).toContain("Bilddauer etwa 7,5 s");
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
