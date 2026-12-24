import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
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

    expect(sentence()).toBe(
      "Jedes Bild bleibt etwa 3 s. Gemischte Übergänge, kräftige Bewegung.",
    );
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
    const ports = await playingPorts();
    const { target, props } = setUp(details(), ports);
    await whenRendered(target, '[data-testid="mood-preview-stage"]');

    const positions = (): number[] =>
      [energySwitch(), dialogEl()?.querySelector("footer")].map(
        (element) => element?.getBoundingClientRect().top ?? Number.NaN,
      );
    const before = positions();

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
        stored: { ...ports.stored, ...chosen, ...(energyPacing ? { energyPacing } : {}) },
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
