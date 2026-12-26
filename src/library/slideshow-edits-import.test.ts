import { describe, expect, it } from "vitest";
import { editedSince, replaceAutomaticTitle, setPicturesAside } from "./slideshow-edits-import";
import type { StoredPicture, StoredSlideshow } from "./stored-slideshow";

const picture = (id: string, overrides: Partial<StoredPicture> = {}): StoredPicture => ({
  id,
  capturedAt: "2025-07-01T10:00:00Z",
  width: 100,
  height: 100,
  fileName: `${id}.jpg`,
  colours: { veil: "#404040", accent: "#C0C0C0" },
  ...overrides,
});

const SHOW: StoredSlideshow = {
  id: "show",
  title: "July 2025",
  createdAt: "2025-07-02T00:00:00Z",
  pictures: ["a", "b", "c"].map((id) => picture(id)),
  secondsPerPicture: 5,
  songs: [],
};

const ids = (slideshow: StoredSlideshow) => slideshow.pictures.map(({ id }) => id);

describe("editedSince", () => {
  it.each<[string, Partial<StoredPicture>]>([
    ["caption", { caption: "Am See" }],
    ["duration", { durationMs: 3000 }],
    ["alone", { alone: true }],
  ])("sees a changed %s", (_field, change) => {
    expect(editedSince(picture("a"), picture("a", change))).toBe(true);
  });

  it("does not take what the app itself finds for an edit", () => {
    const found = picture("a", { colours: { veil: "#101010", accent: "#FFFFFF" } });

    expect(editedSince(picture("a"), found)).toBe(false);
  });
});

describe("setPicturesAside", () => {
  it("takes the given pictures out and ignores ones no longer there", () => {
    expect(ids(setPicturesAside(SHOW, ["b", "gone"]))).toEqual(["a", "c"]);
  });

  it("keeps every picture when none would stay", () => {
    expect(ids(setPicturesAside(SHOW, ["a", "b", "c"]))).toEqual(["a", "b", "c"]);
  });
});

describe("replaceAutomaticTitle", () => {
  it("replaces the title the creation gave", () => {
    expect(replaceAutomaticTitle(SHOW, "July 2025", "July – August 2025").title).toBe(
      "July – August 2025",
    );
  });

  it("keeps a title the user gave", () => {
    const renamed = { ...SHOW, title: "Our summer" };

    expect(replaceAutomaticTitle(renamed, "July 2025", "July – August 2025").title).toBe(
      "Our summer",
    );
  });
});
