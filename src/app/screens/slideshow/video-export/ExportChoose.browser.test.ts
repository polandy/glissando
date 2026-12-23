import { afterEach, describe, expect, it } from "vitest";
import type { AudioCodecChoice, PresetId } from "../../../../video-export";
import { createTranslator } from "../../../i18n/translator";
import { mountWithTranslator } from "../../../testing/mount-with-translator";
import type { ExportSheetState } from "../../../video-export/export-sheet-state";
import ExportChoose from "./ExportChoose.svelte";

const de = createTranslator("de");
type SpaceShortage = Extract<ExportSheetState, { readonly kind: "choose" }>["spaceShortage"];

let destroy = () => {};
afterEach(() => destroy());

function mountChoose(
  audioCodec: AudioCodecChoice | null,
  {
    available = ["720p", "1080p", "4k"],
    spaceShortage = null,
  }: {
    available?: readonly PresetId[];
    spaceShortage?: SpaceShortage;
  } = {},
) {
  const mounted = mountWithTranslator(ExportChoose, {
    view: {
      kind: "choose",
      available,
      preset: "1080p",
      audioCodec,
      spaceShortage,
      starting: false,
    },
    duration: "3:20 min",
    estimate: () => 12_000_000,
    onSelect: () => {},
    onStart: () => {},
    onCancel: () => {},
  });
  destroy = mounted.destroy;
  return mounted.target;
}

function rows(target: HTMLElement) {
  const text = (element: Element | null) => element?.textContent.replace(/\s+/g, " ").trim();
  return [...target.querySelectorAll('[role="radio"]')].map((radio) => [
    text(radio.querySelector("b")),
    text(radio.querySelector("small")),
  ]);
}

function expectSheetReady(target: HTMLElement): void {
  expect(target.querySelectorAll('[role="radio"]')).toHaveLength(3);
  expect(target.textContent).toContain(de.t("videoExport.start"));
}

describe("the video sheet before the start", () => {
  it("has no Apple note when the sound is AAC", () => {
    const target = mountChoose("aac");

    expectSheetReady(target);
    expect(target.textContent).not.toContain(de.t("videoExport.appleNote"));
  });

  it("names the Apple devices once when the sound is Opus", () => {
    const target = mountChoose("opus");

    expectSheetReady(target);
    expect(target.textContent?.split(de.t("videoExport.appleNote"))).toHaveLength(2);
    const note = [...target.querySelectorAll("p")].find((line) =>
      line.textContent.includes(de.t("videoExport.appleNote")),
    );
    expect(note).toBeDefined();
  });

  it("lists no format chips", () => {
    const target = mountChoose("opus");

    expectSheetReady(target);
    expect(target.querySelector(".spec")).toBeNull();
    expect(target.textContent).not.toMatch(/H\.264|AAC|fps|Bilder\/s/);
  });

  it("names each size by what it is for, with its size name and resolution below", () => {
    const target = mountChoose("aac");

    expectSheetReady(target);
    expect(target.querySelector('[role="radiogroup"]')?.getAttribute("aria-label")).toBe(
      "Wofür ist es?",
    );
    expect(rows(target)).toEqual([
      ["Für einen Messenger", "Klein · 1280 × 720"],
      ["Für Handy, Tablet und Computer", "Standard · 1920 × 1080"],
      ["Für einen großen Fernseher", "Groß · 3840 × 2160"],
    ]);
  });

  it("appends the reason to the second line of a size this device cannot encode", () => {
    const target = mountChoose("aac", { available: ["720p", "1080p"] });

    expectSheetReady(target);
    expect(rows(target)[2]).toEqual([
      "Für einen großen Fernseher",
      `Groß · 3840 × 2160 · ${de.t("videoExport.cannotEncode")}`,
    ]);
  });

  it("says before the start how long it takes and to keep Glissando in front", () => {
    const target = mountChoose("aac", {
      spaceShortage: { freeBytes: 1_000_000, neededBytes: 12_000_000, fitting: null },
    });

    expectSheetReady(target);
    const notices = [...target.querySelectorAll(".notice")];
    expect(notices).toHaveLength(2);
    expect(notices[1]?.querySelector("b")?.textContent).toBe(
      "Dauert etwa so lange wie die Diashow: 3:20 min.",
    );
    expect(notices[1]?.textContent).toContain(
      "Lass Glissando im Vordergrund, bis es fertig ist: Das Erstellen pausiert, während du eine andere App benutzt, und bricht ab, wenn du den Tab schließt.",
    );
    expect(notices[1]?.getAttribute("role")).toBeNull();
    expect(target.querySelector("footer")?.textContent).not.toContain("Dauert");
  });
});
