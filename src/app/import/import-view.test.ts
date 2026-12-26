import { describe, expect, it } from "vitest";
import type { PictureImportState } from "../../import/picture-import";
import { MAX_VIDEO_EXCERPT_MS } from "../../library/own-video";
import type { StoredPicture } from "../../library/stored-slideshow";
import type { CullingState } from "./picture-culling";
import {
  canContinue,
  captureRange,
  hasSelection,
  longVideoCount,
  pendingPictureCount,
  picturesPhase,
  skippedNotices,
} from "./import-view";

const picture = (id: string, capturedAt: string): StoredPicture => ({
  id,
  capturedAt,
  width: 300,
  height: 200,
  fileName: `${id}.jpg`,
  colours: { veil: "#404040", accent: "#C0C0C0" },
});

const idle: PictureImportState = {
  total: 0,
  done: 0,
  pictures: [],
  picks: [],
  skipped: [],
  storageFull: false,
  busy: false,
  failed: false,
};
const oneStored = { ...idle, total: 1, done: 1, pictures: [picture("a", "2025-07-01T10:00:00Z")] };

describe("picturesPhase", () => {
  it.each([
    ["nothing chosen yet is empty", idle, "empty"],
    ["files in flight are importing", { ...idle, total: 2, busy: true }, "importing"],
    ["every file processed with a picture is done", oneStored, "done"],
    ["only unreadable files leave it empty", { ...idle, total: 1, done: 1 }, "empty"],
    [
      "a failed import is failed, even with pictures stored",
      { ...oneStored, failed: true },
      "failed",
    ],
  ] as const)("%s", (_, state, phase) => {
    expect(picturesPhase(state)).toBe(phase);
  });
});

describe("pendingPictureCount", () => {
  it("counts the accepted files still being processed while the import runs", () => {
    expect(pendingPictureCount({ ...oneStored, total: 4, done: 1, busy: true })).toBe(3);
  });

  it("is zero once the import has settled", () => {
    expect(pendingPictureCount(oneStored)).toBe(0);
  });
});

const culled: CullingState = { checking: null, groups: [], setAsideCount: 0 };

describe("canContinue", () => {
  it.each([
    ["with a stored picture and nothing in flight", oneStored, true],
    ["not without any picture", idle, false],
    ["not while pictures are being downscaled", { ...oneStored, total: 2, busy: true }, false],
    ["not after the import failed", { ...oneStored, failed: true }, false],
  ] as const)("continues %s: %s", (_, state, expected) => {
    expect(canContinue(state, culled)).toBe(expected);
  });

  it("does not continue while pictures are being checked for similar shots and blur", () => {
    expect(canContinue(oneStored, { ...culled, checking: { checked: 0, total: 1 } })).toBe(false);
  });
});

describe("hasSelection", () => {
  it.each([
    ["a stored picture", oneStored, true],
    ["files in flight", { ...idle, total: 1, busy: true }, true],
    ["nothing", idle, false],
  ] as const)("%s counts as a selection: %s", (_, state, expected) => {
    expect(hasSelection(state)).toBe(expected);
  });
});

describe("captureRange", () => {
  it("spans the first to the last capture date of pictures in capture order", () => {
    const pictures = [picture("a", "2025-07-01T10:00:00Z"), picture("b", "2025-08-03T09:00:00Z")];
    expect(captureRange(pictures)).toEqual({
      from: "2025-07-01T10:00:00Z",
      to: "2025-08-03T09:00:00Z",
    });
  });

  it("has no range without pictures", () => {
    expect(captureRange([])).toBeNull();
  });
});

describe("skippedNotices", () => {
  it("tells the files not readable as pictures, the pictures not decodable, the photos not downloaded and both kinds of duplicates apart", () => {
    expect(
      skippedNotices([
        { fileName: "notes.txt", reason: "unsupported" },
        { fileName: "IMG_1.HEIC", reason: "notDownloaded" },
        { fileName: "beach.jpg", reason: "alreadyIn" },
        { fileName: "hill.jpg", reason: "chosenTwice" },
        { fileName: "broken.jpg", reason: "unreadable" },
        { fileName: "IMG_2.HEIC", reason: "notDownloaded" },
        { fileName: "huge.jpg", reason: "undecodable" },
        { fileName: "wall.png", reason: "tooLarge" },
        { fileName: "odd.avi", reason: "videoUnplayable" },
        { fileName: "tiny.mp4", reason: "videoTooShort" },
      ]),
    ).toEqual({
      unreadable: ["notes.txt", "broken.jpg"],
      undecodable: ["huge.jpg"],
      tooLarge: ["wall.png"],
      notDownloaded: ["IMG_1.HEIC", "IMG_2.HEIC"],
      alreadyIn: ["beach.jpg"],
      chosenTwice: ["hill.jpg"],
      videosRefused: [
        { fileName: "odd.avi", reason: "videoUnplayable" },
        { fileName: "tiny.mp4", reason: "videoTooShort" },
      ],
    });
  });

  it("has nothing to tell without skipped files", () => {
    expect(skippedNotices([])).toEqual({
      videosRefused: [],
      unreadable: [],
      undecodable: [],
      tooLarge: [],
      notDownloaded: [],
      alreadyIn: [],
      chosenTwice: [],
    });
  });
});

describe("longVideoCount", () => {
  const clip = (video?: { sourceMs: number }): Pick<StoredPicture, "video"> =>
    video === undefined ? {} : { video: { mediaId: "v", startMs: 0, endMs: 1000, ...video } };

  it("counts the videos longer than an excerpt can be", () => {
    expect(
      longVideoCount([
        clip(),
        clip({ sourceMs: MAX_VIDEO_EXCERPT_MS }),
        clip({ sourceMs: MAX_VIDEO_EXCERPT_MS + 1 }),
      ]),
    ).toBe(1);
  });
});
