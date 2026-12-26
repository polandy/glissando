import { describe, expect, it } from "vitest";
import { whatsNewToShow } from "./whats-new-to-show";
import { parseWhatsNew, type WhatsNewFile } from "./whatsnew-file";

// Spec: docs/dev/app/WHATSNEW.md (What the app shows)
function point(what: string): string {
  return `- **${what}.** A sentence. \`Library\``;
}

function section(version: string, ...whats: string[]): string[] {
  return [
    `## ${version}`,
    "### de",
    ...whats.map(point),
    "### en",
    ...whats.map((w) => point(`${w} en`)),
  ];
}

function parsed(...lines: string[]): WhatsNewFile {
  const result = parseWhatsNew(
    ["# What's new", "languages: de, en", "since: 0.1.20", ...lines].join("\n"),
  );
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return result.file;
}

const FILE = parsed(
  ...section("0.1.30", "Pending"),
  ...section("0.1.27", "A", "B", "C", "D"),
  "## 0.1.26",
  "nothing visible: server clean-up only",
  ...section("0.1.25", "E"),
  ...section("0.1.24", "F"),
  ...section("0.1.23", "G"),
);

const whats = (points: readonly { what: string }[]) => points.map((p) => p.what);

describe("whatsNewToShow", () => {
  it("shows nothing on first use and stores the running version at once", () => {
    expect(whatsNewToShow({ file: FILE, running: "0.1.27", seen: null, language: "en" })).toEqual({
      show: false,
      storeNow: "0.1.27",
    });
  });

  it("treats a stored value that is no version as first use", () => {
    expect(
      whatsNewToShow({ file: FILE, running: "0.1.27", seen: "garbage", language: "en" }),
    ).toEqual({
      show: false,
      storeNow: "0.1.27",
    });
  });

  it("after an update shows the new version's points and stores the version only when closed", () => {
    const decision = whatsNewToShow({
      file: FILE,
      running: "0.1.25",
      seen: "0.1.24",
      language: "de",
    });

    expect(decision).toEqual({
      show: true,
      notice: [
        { version: "0.1.25", points: [{ what: "E.", sentence: "A sentence.", place: "Library" }] },
      ],
      earlier: [],
      storeOnClose: "0.1.25",
    });
  });

  it("speaks the person's language", () => {
    const decision = whatsNewToShow({
      file: FILE,
      running: "0.1.25",
      seen: "0.1.24",
      language: "en",
    });

    expect(decision.show && whats(decision.notice[0]?.points ?? [])).toEqual(["E en."]);
  });

  it("falls back to the file's first language for a language it lacks", () => {
    const decision = whatsNewToShow({
      file: FILE,
      running: "0.1.25",
      seen: "0.1.24",
      language: "fr",
    });

    expect(decision.show && whats(decision.notice[0]?.points ?? [])).toEqual(["E."]);
  });

  it("caps the notice at three points per version", () => {
    const decision = whatsNewToShow({
      file: FILE,
      running: "0.1.27",
      seen: "0.1.25",
      language: "de",
    });

    expect(decision.show && whats(decision.notice[0]?.points ?? [])).toEqual(["A.", "B.", "C."]);
  });

  it("after skipped versions shows the three newest with points, newest first, the rest as earlier", () => {
    const decision = whatsNewToShow({
      file: FILE,
      running: "0.1.27",
      seen: "0.1.22",
      language: "de",
    });

    expect(decision.show && decision.notice.map((v) => v.version)).toEqual([
      "0.1.27",
      "0.1.25",
      "0.1.24",
    ]);
    expect(decision.show && decision.earlier.map((v) => v.version)).toEqual(["0.1.23"]);
    expect(decision.show && decision.storeOnClose).toBe("0.1.27");
  });

  it("lists every point of an earlier version", () => {
    const file = parsed(
      ...section("0.1.30", "H"),
      ...section("0.1.29", "I"),
      ...section("0.1.28", "J"),
      ...section("0.1.27", "A", "B", "C", "D"),
    );
    const decision = whatsNewToShow({ file, running: "0.1.30", seen: "0.1.26", language: "de" });

    expect(decision.show && whats(decision.earlier[0]?.points ?? [])).toEqual([
      "A.",
      "B.",
      "C.",
      "D.",
    ]);
  });

  it("shows what an old seen version missed of the sections the file still keeps", () => {
    const decision = whatsNewToShow({
      file: FILE,
      running: "0.1.24",
      seen: "0.1.2",
      language: "de",
    });

    expect(decision.show && decision.notice.map((v) => v.version)).toEqual(["0.1.24", "0.1.23"]);
  });

  it.each([
    ["the same version", "0.1.27", "0.1.27"],
    ["a rollback", "0.1.25", "0.1.27"],
  ])("shows nothing and keeps the seen version on %s", (_, running, seen) => {
    expect(whatsNewToShow({ file: FILE, running, seen, language: "de" })).toEqual({
      show: false,
      storeNow: null,
    });
  });

  it("after a rollback and the update again shows nothing a second time", () => {
    const back = whatsNewToShow({ file: FILE, running: "0.1.25", seen: "0.1.27", language: "de" });
    const seenAfterRollback = back.show ? back.storeOnClose : (back.storeNow ?? "0.1.27");

    expect(
      whatsNewToShow({ file: FILE, running: "0.1.27", seen: seenAfterRollback, language: "de" }),
    ).toEqual({
      show: false,
      storeNow: null,
    });
  });

  it("shows nothing for a version marked nothing visible and still moves the seen version", () => {
    expect(
      whatsNewToShow({ file: FILE, running: "0.1.26", seen: "0.1.25", language: "de" }),
    ).toEqual({
      show: false,
      storeNow: "0.1.26",
    });
  });

  it("shows nothing for a version without a section and still moves the seen version", () => {
    expect(
      whatsNewToShow({ file: FILE, running: "0.1.28", seen: "0.1.27", language: "de" }),
    ).toEqual({
      show: false,
      storeNow: "0.1.28",
    });
  });

  it("still shows a skipped version's points when the running one has none", () => {
    const decision = whatsNewToShow({
      file: FILE,
      running: "0.1.26",
      seen: "0.1.24",
      language: "de",
    });

    expect(decision.show && decision.notice.map((v) => v.version)).toEqual(["0.1.25"]);
    expect(decision.show && decision.storeOnClose).toBe("0.1.26");
  });

  it("ignores sections above the running version", () => {
    const decision = whatsNewToShow({
      file: FILE,
      running: "0.1.27",
      seen: "0.1.26",
      language: "de",
    });

    expect(decision.show && decision.notice.map((v) => v.version)).toEqual(["0.1.27"]);
  });

  it("shows nothing and keeps the seen version when the file could not be read", () => {
    expect(
      whatsNewToShow({ file: null, running: "0.1.27", seen: "0.1.25", language: "de" }),
    ).toEqual({
      show: false,
      storeNow: null,
    });
  });

  it("shows nothing and keeps the seen version when the running version is no version", () => {
    expect(whatsNewToShow({ file: FILE, running: "dev", seen: "0.1.25", language: "de" })).toEqual({
      show: false,
      storeNow: null,
    });
  });
});
