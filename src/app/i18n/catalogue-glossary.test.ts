import { describe, expect, it } from "vitest";
import { de } from "./catalogue-de";
import { en } from "./catalogue-en";

/** Banned variants from the "Not" column of docs/dev/COPY.md, with the glossary word to use. */
const BANNED: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bmedia\b/i, "pictures"],
  [/\bphotos?\b/i, "pictures"],
  [/\bfilm\b/i, "slideshow"],
  [/\bthe show\b/i, "slideshow"],
  [/\b(track|tracks|soundtrack|playlist)\b/i, "song / music"],
  [/\bDefault\b/i, "Automatic"],
  [/\b(Custom|Own choice)\b|\bown choice\b/i, "Automatic"],
  [/\bDiscard\b/, "Remove"],
  [/\bClear\b/, "Remove"],
  [/\bExport(ing|ed)?\b/i, "Share / Save"],
  [/\bbackend\b/i, "Glissando server"],
  [/\bdownsiz/i, "downscaled"],
  [/\bFullscreen\b/, "Full screen"],
  [/\b(Unpair|Separate|Detach)\b/i, "Split"],
  [/\bTrimmed\b/, "Excerpt"],
  [/\bFine settings\b/, "More settings"],
  [/\bKen Burns\b/i, "motion"],
  [/\bBPM\b/, "beat"],
  [/\bdB\b/, "plain words"],
  [/^Cut$/, "Hard cut"],
  [/^(Own|Duration)$|\bpicture times\b/i, "Automatic / Picture length"],
  [
    /\bown (timing|motion|duration|transitions?|order|settings)\b|^\s*own$|\bof your own\b/i,
    "Chosen",
  ],
  [/levelled/i, "Same volume as the other songs"],
  [/distortion/i, "dropped"],
];

// The Video, Web page, Share page and file page sheets and the settings keys belong to package P4.
const OWNED_BY_P4 = ["videoExport.", "htmlExport.", "htmlPage.", "sharePage.", "filePage."];
const isOwnedByP4 = (key: string): boolean => OWNED_BY_P4.some((prefix) => key.startsWith(prefix));

/** Keys a pattern may not judge: "Film" is a look's name, and the two decibel keys show a measured number with its unit. */
const EXEMPT = new Set<string>(["look.film", "units.decibels", "music.volumeHintCappedShort"]);

/** Placeholder names such as {track} are code, not copy. */
const strings = (value: unknown): string[] =>
  (typeof value === "string" ? [value] : Object.values(value as Record<string, string>)).map(
    (text) => text.replace(/\{\w+\}/g, ""),
  );

describe("English catalogue against the glossary", () => {
  const hits: string[] = [];
  for (const [key, value] of Object.entries(en)) {
    if (isOwnedByP4(key) || key.startsWith("settings.") || EXEMPT.has(key)) continue;
    for (const text of strings(value)) {
      for (const [pattern, use] of BANNED) {
        if (pattern.test(text)) hits.push(`${key}: ${pattern} (use ${use}) in "${text}"`);
      }
    }
  }

  it("uses no banned variant", () => {
    expect(hits).toEqual([]);
  });
});

/** The German mirror of "own" for a value set by hand, with the glossary word to use. */
const BANNED_GERMAN: ReadonlyArray<readonly [RegExp, string]> = [
  [
    /\beigene[mnrs]? (Zeitablauf|Bewegung|Dauer|Übergang|Reihenfolge|Einstellungen|Kapitel|Lautstärke)\b|^\s*eigener?$/i,
    "Gewählt",
  ],
  [/\b(Ihr|Ihre[mnrs]?|Ihnen)\b|[a-zäöüß,] Sie\b/, "du / dein"],
  [/slideshow/i, "Diashow"],
];

describe("German catalogue against the glossary", () => {
  const hits: string[] = [];
  for (const [key, value] of Object.entries(de)) {
    for (const text of strings(value)) {
      for (const [pattern, use] of BANNED_GERMAN) {
        if (pattern.test(text)) hits.push(`${key}: ${pattern} (use ${use}) in "${text}"`);
      }
    }
  }

  it("uses no banned variant", () => {
    expect(hits).toEqual([]);
  });
});
