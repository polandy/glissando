import { parseWhatsNew, type WhatsNewFile } from "../whatsnew-file";

/** A version and the bold part of each of its points; null marks "nothing visible". */
export type NewsSection = readonly [version: string, whats: readonly string[] | null];

const point = (what: string, sentence: string, place: string) =>
  `- **${what}.** ${sentence} \`${place}\``;

/** The text of a `whatsnew.md` with these sections, German and English. */
export function newsFile(sections: readonly NewsSection[]): string {
  const lines = sections.flatMap(([version, whats]) =>
    whats === null
      ? [`## ${version}`, "nothing visible: internal"]
      : [
          `## ${version}`,
          "### de",
          ...whats.map((what) => point(what, "So geht es.", "Diashow > Stimmung")),
          "### en",
          ...whats.map((what) => point(`${what} en`, "This is how.", "Slideshow > Mood")),
        ],
  );
  return ["# What's new", "languages: de, en", "since: 0.1.20", ...lines].join("\n");
}

export function parsedNews(text: string): WhatsNewFile {
  const parsed = parseWhatsNew(text);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
  return parsed.file;
}
