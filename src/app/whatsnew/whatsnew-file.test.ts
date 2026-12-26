import { describe, expect, it } from "vitest";
import { compareVersions, parseWhatsNew, type WhatsNewProblem } from "./whatsnew-file";

// Spec: docs/dev/app/WHATSNEW.md (rule R1: grammar)
const HEADER = ["# What's new", "", "languages: de, en", "since: 0.1.26", ""];

function file(...lines: string[]): string {
  return [...HEADER, ...lines].join("\n");
}

function problemsOf(text: string): readonly WhatsNewProblem[] {
  const parsed = parseWhatsNew(text);
  return parsed.ok ? [] : parsed.problems;
}

const DE_POINT =
  "- **Bilddauer an einem Ort.** Wie lange ein Bild steht, stellst du im Blatt Stimmung ein. `Diashow > Stimmung`";
const EN_POINT =
  "- **Picture length in one place.** Set how long a picture stays in the Mood sheet. `Slideshow > Mood`";

describe("parseWhatsNew", () => {
  it("reads the header of a file without sections", () => {
    const parsed = parseWhatsNew(file());

    expect(parsed).toEqual({
      ok: true,
      file: { languages: ["de", "en"], since: "0.1.26", sections: [] },
    });
  });

  it("reads a section's points per language, split into what, sentence and place", () => {
    const parsed = parseWhatsNew(
      file("## 0.1.27", "", "### de", "", DE_POINT, "", "### en", "", EN_POINT),
    );

    expect(parsed.ok && parsed.file.sections).toEqual([
      {
        version: "0.1.27",
        line: 6,
        kind: "points",
        points: {
          de: [
            {
              what: "Bilddauer an einem Ort.",
              sentence: "Wie lange ein Bild steht, stellst du im Blatt Stimmung ein.",
              place: "Diashow > Stimmung",
            },
          ],
          en: [
            {
              what: "Picture length in one place.",
              sentence: "Set how long a picture stays in the Mood sheet.",
              place: "Slideshow > Mood",
            },
          ],
        },
      },
    ]);
  });

  it("reads a release without visible news as nothing visible, with its reason", () => {
    const parsed = parseWhatsNew(file("## 0.1.26", "nothing visible: server clean-up only"));

    expect(parsed.ok && parsed.file.sections).toEqual([
      { version: "0.1.26", line: 6, kind: "nothing-visible", reason: "server clean-up only" },
    ]);
  });

  it.each([
    ["a missing title", ["languages: de", "since: 0.1.26"], "title"],
    ["a missing languages line", ["# What's new", "since: 0.1.26"], "languages:"],
    ["a missing since line", ["# What's new", "languages: de"], "since:"],
    ["a since that is no version", ["# What's new", "languages: de", "since: next"], "since:"],
    ["a language named twice", ["# What's new", "languages: de, de", "since: 0.1.26"], "de"],
    [
      "an unknown header line",
      ["# What's new", "languages: de", "since: 0.1.26", "owner: x"],
      "owner: x",
    ],
  ])("refuses %s in the header", (_, lines, named) => {
    const problems = problemsOf(lines.join("\n"));

    expect(problems).toHaveLength(1);
    expect(problems[0]?.message).toContain(named);
  });

  it.each([
    ["a heading that is no version", ["## next", "nothing visible: x"], null, "next"],
    [
      "the same version twice",
      ["## 0.1.27", "nothing visible: x", "## 0.1.27", "nothing visible: y"],
      "0.1.27",
      "twice",
    ],
    ["an empty section", ["## 0.1.27"], "0.1.27", "empty"],
    ["nothing visible without a reason", ["## 0.1.27", "nothing visible:"], "0.1.27", "reason"],
    [
      "nothing visible beside points",
      ["## 0.1.27", "nothing visible: x", "### de", DE_POINT, "### en", EN_POINT],
      "0.1.27",
      "nothing visible",
    ],
    ["a missing language", ["## 0.1.27", "### de", DE_POINT], "0.1.27", "en"],
    [
      "a language the header does not name",
      ["## 0.1.27", "### de", DE_POINT, "### en", EN_POINT, "### fr", EN_POINT],
      "0.1.27",
      "fr",
    ],
    [
      "languages out of the header's order",
      ["## 0.1.27", "### en", EN_POINT, "### de", DE_POINT],
      "0.1.27",
      "order",
    ],
    [
      "a language block without points",
      ["## 0.1.27", "### de", "### en", EN_POINT],
      "0.1.27",
      "de",
    ],
    [
      "a different number of points per language",
      ["## 0.1.27", "### de", DE_POINT, DE_POINT, "### en", EN_POINT],
      "0.1.27",
      "same number",
    ],
    [
      "six points",
      [
        "## 0.1.27",
        "### de",
        ...Array<string>(6).fill(DE_POINT),
        "### en",
        ...Array<string>(6).fill(EN_POINT),
      ],
      "0.1.27",
      "5",
    ],
    [
      "a point without a place",
      ["## 0.1.27", "### de", "- **Was.** Ein Satz.", "### en", EN_POINT],
      "0.1.27",
      "point",
    ],
    [
      "a point without bold",
      ["## 0.1.27", "### de", "- Was. Ein Satz. `Diashow`", "### en", EN_POINT],
      "0.1.27",
      "point",
    ],
    [
      "a point with a link",
      ["## 0.1.27", "### de", "- **Was.** Siehe [hier](x). `Diashow`", "### en", EN_POINT],
      "0.1.27",
      "Markdown",
    ],
    [
      "a point with an issue number",
      ["## 0.1.27", "### de", "- **Was.** Wie in #634. `Diashow`", "### en", EN_POINT],
      "0.1.27",
      "issue",
    ],
    [
      "a point with a URL",
      ["## 0.1.27", "### de", "- **Was.** Auf https://x.y lesen. `Diashow`", "### en", EN_POINT],
      "0.1.27",
      "URL",
    ],
    [
      "a place with a URL",
      ["## 0.1.27", "### de", "- **Was.** Ein Satz. `https://x.y`", "### en", EN_POINT],
      "0.1.27",
      "URL",
    ],
    [
      "a place with an issue number",
      ["## 0.1.27", "### de", "- **Was.** Ein Satz. `Diashow #634`", "### en", EN_POINT],
      "0.1.27",
      "issue",
    ],
    [
      "a place with Markdown",
      ["## 0.1.27", "### de", "- **Was.** Ein Satz. `Diashow > _Stimmung_`", "### en", EN_POINT],
      "0.1.27",
      "Markdown",
    ],
    [
      "two nothing visible lines",
      ["## 0.1.27", "nothing visible: x", "nothing visible: y"],
      "0.1.27",
      "once",
    ],
    [
      "a place with an empty label",
      ["## 0.1.27", "### de", "- **Was.** Ein Satz. `Diashow > `", "### en", EN_POINT],
      "0.1.27",
      "place",
    ],
    [
      "a stray line",
      ["## 0.1.27", "### de", DE_POINT, "more text", "### en", EN_POINT],
      "0.1.27",
      "more text",
    ],
  ])("refuses %s, naming the version", (_, lines, version, named) => {
    const problems = problemsOf(file(...lines));

    expect(problems.length).toBeGreaterThan(0);
    expect(problems[0]?.version).toBe(version);
    expect(problems[0]?.message).toContain(named);
  });

  it("counts 160 characters before the place, umlauts as one", () => {
    const what = "**Ä.**";
    const at = (length: number) => `- ${what} ${"ö".repeat(length - "Ä. ".length)} \`Diashow\``;
    const section = (point: string) => file("## 0.1.27", "### de", point, "### en", EN_POINT);

    expect(problemsOf(section(at(160)))).toEqual([]);
    expect(problemsOf(section(at(161)))[0]?.message).toContain("160");
  });

  it("names the line of each problem", () => {
    const problems = problemsOf(file("## 0.1.27", "### de", "- broken", "### en", EN_POINT));

    expect(problems[0]?.line).toBe(8);
  });
});

describe("compareVersions", () => {
  it.each([
    ["0.1.9", "0.1.10", -1],
    ["0.2.0", "0.1.99", 1],
    ["1.0.0", "0.9.9", 1],
    ["0.1.25", "0.1.25", 0],
  ])("orders %s against %s by number, not by text", (a, b, sign) => {
    expect(Math.sign(compareVersions(a, b))).toBe(sign);
  });
});
