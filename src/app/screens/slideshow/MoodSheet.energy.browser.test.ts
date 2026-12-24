import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { levelMs, syntheticLoudness } from "../../../compose/energy/testing/synthetic-loudness";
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
} from "./mood-sheet-browser-harness";

afterEach(cleanupMoodSheet);

async function quietThenLoudPorts(energyPacing: boolean) {
  const store = new MemoryLibraryStore();
  await store.putMusic("m", new Blob([]));
  await store.putMusicLoudness(
    "m",
    syntheticLoudness([...levelMs(-30, 15_000), ...levelMs(-12, 15_000)]),
  );
  return playingPorts(
    {
      songs: [{ id: "m", fileName: "m.mp3", durationMs: 30_000, mimeType: "audio/mpeg" }],
      ...(energyPacing ? { energyPacing } : {}),
    },
    store,
  );
}

const STRIP = "figure";

describe("MoodSheet energy pacing", () => {
  it("shows the energy switch off by default, under every mood including Custom", () => {
    setUp(details());

    expect(energySwitch()?.checked).toBe(false);
  });

  it("shows the energy switch checked once the slideshow stores it on", () => {
    setUp(details({ energyPacing: true, mood: "calm" }));

    expect(energySwitch()?.checked).toBe(true);
  });

  it("stores the energy switch at once, like a mood tile", () => {
    const { energyPacings } = setUp(details());

    energySwitch()?.click();
    flushSync();

    expect(energyPacings).toEqual([true]);
  });

  it("keeps the switch's own hint", () => {
    setUp(details({ energyPacing: true }), previewPorts({ energyPacing: true }));

    expect(text(dialogEl())).toContain(
      "Langsamer, wenn es leise ist, schneller, wenn es laut ist, ein starker Wechsel bei einem Drop",
    );
  });

  it("leaves out the energy strip while the switch is off", async () => {
    const { target } = setUp(details(), await quietThenLoudPorts(false));

    await whenRendered(target, '[data-testid="mood-preview-stage"]');

    expect(dialogEl()?.querySelector(STRIP)).toBeNull();
  });

  it("lays the energy strip into the preview's lower edge once the switch is on", async () => {
    const { target } = setUp(details({ energyPacing: true }), await quietThenLoudPorts(true));

    await whenRendered(target, STRIP);

    const strip = dialogEl()?.querySelector(STRIP)?.getBoundingClientRect();
    const stage = dialogEl()
      ?.querySelector('[data-testid="mood-preview-stage"]')
      ?.getBoundingClientRect();
    expect(strip?.bottom).toBeCloseTo(stage?.bottom ?? 0, 0);
    expect(strip?.top).toBeGreaterThan(stage?.top ?? 0);
  });

  it("gives a range when the energy switch is on", async () => {
    const { target } = setUp(details({ energyPacing: true }), await quietThenLoudPorts(true));

    await whenRendered(target, STRIP);

    expect(sentence()).toMatch(
      /^Jedes Bild bleibt [\d,]+ s bis [\d,]+ s, länger, wo die Musik leise ist\./,
    );
  });
});
