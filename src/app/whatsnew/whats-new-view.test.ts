import { describe, expect, it } from "vitest";
import { newsFile, parsedNews } from "./testing/news-file";
import { publishedVersions } from "./whats-new-to-show";
import { placeLine, pointTitle, whatsNewNotice } from "./whats-new-view";

// Spec: docs/dev/app/WHATSNEW_SCREEN.md
const FILE = parsedNews(
  newsFile([
    ["0.1.30", ["Pending"]],
    ["0.1.27", ["A", "B", "C", "D"]],
    ["0.1.26", null],
    ["0.1.25", ["E"]],
    ["0.1.24", ["F"]],
    ["0.1.23", ["G", "H"]],
  ]),
);

const versionsOf = (versions: readonly { version: string }[]) => versions.map((v) => v.version);

describe("whatsNewNotice", () => {
  it("has nothing while the seen version is the running one", () => {
    expect(
      whatsNewNotice({ file: FILE, running: "0.1.27", seen: "0.1.27", language: "en" }),
    ).toBeNull();
  });

  it("names no earlier version when only the running version is new", () => {
    const notice = whatsNewNotice({
      file: FILE,
      running: "0.1.27",
      seen: "0.1.26",
      language: "en",
    });

    expect(notice?.since).toBeNull();
    expect(notice?.updateCount).toBe(1);
    expect(notice?.pointCount).toBe(4);
    expect(notice?.versions[0]?.points).toHaveLength(3);
    expect(notice?.recent[0]?.points).toHaveLength(4);
    expect(notice?.earlier).toEqual([]);
  });

  it("names the seen version, and counts every skipped version and point", () => {
    const notice = whatsNewNotice({
      file: FILE,
      running: "0.1.27",
      seen: "0.1.22",
      language: "en",
    });

    expect(notice?.since).toBe("0.1.22");
    expect(notice?.updateCount).toBe(4);
    expect(notice?.pointCount).toBe(8);
    expect(versionsOf(notice?.recent ?? [])).toEqual(["0.1.27", "0.1.25", "0.1.24"]);
    expect(versionsOf(notice?.earlier ?? [])).toEqual(["0.1.23"]);
  });

  it("names the seen version when the only news are a skipped version's", () => {
    const notice = whatsNewNotice({
      file: FILE,
      running: "0.1.26",
      seen: "0.1.24",
      language: "en",
    });

    expect(notice?.since).toBe("0.1.24");
    expect(versionsOf(notice?.versions ?? [])).toEqual(["0.1.25"]);
  });
});

describe("publishedVersions", () => {
  it("lists every version up to the running one that has points, newest first, all its points", () => {
    const versions = publishedVersions({ file: FILE, running: "0.1.27", language: "de" });

    expect(versionsOf(versions)).toEqual(["0.1.27", "0.1.25", "0.1.24", "0.1.23"]);
    expect(versions[0]?.points.map((point) => point.what)).toEqual(["A.", "B.", "C.", "D."]);
  });

  it("is empty for a file that could not be read", () => {
    expect(publishedVersions({ file: null, running: "0.1.27", language: "de" })).toEqual([]);
  });
});

describe("a point's words", () => {
  it("drops the full stop of the bold part, as a title has none", () => {
    expect(pointTitle({ what: "See what is new.", sentence: "", place: "" })).toBe(
      "See what is new",
    );
  });

  it("joins the labels of the place with the app's separator", () => {
    expect(placeLine({ what: "", sentence: "", place: "Settings > Version" })).toBe(
      "Settings · Version",
    );
  });
});
