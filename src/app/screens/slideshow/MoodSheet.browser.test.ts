import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { levelMs, syntheticLoudness } from "../../../compose/energy/testing/synthetic-loudness";
import type { SongBeats } from "../../../compose/playlist";
import { setSecondsPerPicture } from "../../../library/slideshow-edits-timing";
import { MemoryLibraryStore } from "../../../library/testing/memory-store";
import { whenRendered } from "../../testing/when-rendered";
import {
  cleanupMoodSheet,
  details,
  dialogEl,
  energySwitch,
  playingPorts,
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

const CALM = "Jedes Bild bleibt etwa 7 s. Weiche Überblendungen, sanfte Bewegung.";
const KEEPS =
  "Bilder mit gewählter Bilddauer, gewähltem Übergang oder gewählter Bewegung behalten sie.";

describe("MoodSheet", () => {
  it("says in one sentence what Ruhig looks like", () => {
    setUp(details({ mood: "calm" }), previewPorts({ mood: "calm" }));

    expect(tile("calm").getAttribute("aria-checked")).toBe("true");
    expect(sentence()).toBe(CALM);
    expect(text(dialogEl())).toContain(KEEPS);
    expect(dialogEl()?.querySelector("dl")).toBeNull();
  });

  it("changes the sentence when another mood is chosen", () => {
    const { props } = setUp(details({ mood: "calm" }));
    expect(sentence()).toBe(CALM);

    props.slideshow = details({ mood: "lively" });
    flushSync();

    expect(sentence()).toBe("Jedes Bild bleibt etwa 3 s. Gemischte Übergänge, kräftige Bewegung.");
  });

  it("after leaving Ruhig by a picture length the sheet names the gentle motion that plays", () => {
    const left = setSecondsPerPicture({ ...previewPorts().stored, mood: "calm" }, 7);
    setUp(details({ motion: left.motion ?? null }), previewPorts(left));

    expect(tile("custom").getAttribute("aria-checked")).toBe("true");
    expect(sentence()).toContain("Bewegung: Sanft.");
    expect(sentence()).not.toContain("Automatisch");
  });

  it("has no badge naming the mood in its head", () => {
    setUp(details({ mood: "calm" }));

    expect(tile("calm").getAttribute("aria-checked")).toBe("true");
    expect(dialogEl()?.querySelector('[data-testid="section-state"]')).toBeNull();
  });

  it("stores a tapped tile at once", () => {
    const { moods } = setUp(details());

    tile("lively").click();
    flushSync();

    expect(moods).toEqual(["lively"]);
  });

  it("stores Custom at once from its own tile, not through the reset", () => {
    const { moods, moodResets } = setUp(details({ mood: "calm" }));

    tile("custom").click();
    flushSync();

    expect(moods).toEqual([undefined]);
    expect(moodResets).toEqual([]);
  });

  it("leaves out the live preview while the slideshow has no pictures", () => {
    setUp(details());

    expect(dialogEl()?.querySelector('[data-testid="mood-preview-stage"]')).toBeNull();
  });

  it("shows the live preview once the slideshow has pictures", async () => {
    const { target } = setUp(details(), await playingPorts());

    await whenRendered(target, '[data-testid="mood-preview-stage"]');
  });
});

describe.each([
  [320, 640, "light"],
  [320, 640, "dark"],
  [412, 915, "light"],
  [412, 915, "dark"],
] as const)("MoodSheet at %i×%i, %s", (width, height, theme) => {
  it("scrolls nowhere sideways and moves nothing when the mood or the energy changes", async () => {
    await page.viewport(width, height);
    document.documentElement.setAttribute("data-theme", theme);
    // A song with loudness and a tempo, so the range and the beat wordings are reserved too.
    const store = new MemoryLibraryStore();
    await store.putMusic("m", new Blob([]));
    await store.putMusicLoudness(
      "m",
      syntheticLoudness([...levelMs(-30, 15_000), ...levelMs(-12, 15_000)]),
    );
    const ports = await playingPorts(
      {
        songs: [{ id: "m", fileName: "m.mp3", durationMs: 30_000, mimeType: "audio/mpeg" }],
        energyPacing: true,
      },
      store,
    );
    const beats: SongBeats = new Map([
      ["m", { kind: "beats", beatsMs: [0, 1000, 2000], beatsPerMinute: 60 }],
    ]);
    const { target, props } = setUp(details(), ports, beats);
    // The strip shows once the loudness is read, and with it every wording.
    await whenRendered(target, "figure");

    const positions = (): number[] =>
      [energySwitch(), dialogEl()?.querySelector("footer")].map(
        (element) => element?.getBoundingClientRect().top ?? Number.NaN,
      );
    const before = positions();
    const switchedOff = { ...ports.stored };
    delete switchedOff.energyPacing;

    for (const [mood, energyPacing] of [
      ["calm", false],
      ["lively", true],
      [undefined, true],
      ["calm", true],
    ] as const) {
      const chosen = mood === undefined ? {} : { mood };
      props.slideshow = details({ ...chosen, energyPacing });
      props.previewPorts = {
        ...ports,
        stored: { ...switchedOff, ...chosen, ...(energyPacing ? { energyPacing } : {}) },
      };
      flushSync();

      expect(positions()).toEqual(before);
      const root = document.documentElement;
      expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
      const dialog = dialogEl();
      expect(dialog?.scrollWidth).toBeLessThanOrEqual(dialog?.clientWidth ?? 0);
    }
  });
});

describe.each([
  [320, 640, "light"],
  [320, 640, "dark"],
  [412, 915, "light"],
  [412, 915, "dark"],
] as const)("MoodSheet with the fold open at %i×%i, %s", (width, height, theme) => {
  it("scrolls nowhere sideways", async () => {
    await page.viewport(width, height);
    document.documentElement.setAttribute("data-theme", theme);
    setUp(details(), previewPorts());

    const head = page.getByRole("button", { name: /^Übergänge und Bewegung/ }).element();
    (head as HTMLElement).click();
    flushSync();
    const motion = page.getByRole("radiogroup", { name: "Bewegung" });
    await Promise.all(
      document
        .getAnimations()
        .filter((animation) => "transitionProperty" in animation)
        .map((animation) => animation.finished),
    );

    expect(motion.element()).toBeTruthy();
    const root = document.documentElement;
    expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    const dialog = dialogEl();
    expect(dialog?.scrollWidth).toBeLessThanOrEqual(dialog?.clientWidth ?? 0);
  });
});
