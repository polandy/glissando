import { afterEach, describe, expect, it } from "vitest";
import type { SlideshowChapter } from "../../../compose/chapters-of-slideshow";
import { mountWithTranslator } from "../../testing/mount-with-translator";
import { NO_SELECTION } from "./strip-selection";
import type { PictureTile } from "../view-models";
import PictureStrip from "./PictureStrip.svelte";

let destroy: (() => void) | null = null;
afterEach(() => {
  destroy?.();
  destroy = null;
});

const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

function picture(id: string): PictureTile {
  return {
    id,
    thumbnailUrl: PIXEL,
    capturedAt: "2025-07-01T10:00:00Z",
    ownMotion: false,
    ownDurationMs: null,
    ownTransition: null,
    pairedWithNumber: null,
    rejoinsWithNumber: null,
    blurredFill: false,
    alone: false,
    colours: { veil: "#404040", accent: "#C0C0C0" },
  };
}

function chapter(overrides: Partial<SlideshowChapter> = {}): SlideshowChapter {
  return {
    kind: "automatic",
    anchorPictureId: "p2",
    title: "Porto",
    subtitle: "Tag 3 · 21. Juni",
    automaticTitle: "Porto",
    automaticSubtitle: "Tag 3 · 21. Juni",
    titleEdited: false,
    subtitleEdited: false,
    hidden: false,
    ...overrides,
  };
}

function mountStrip(
  chapters: readonly SlideshowChapter[],
  pictures: readonly PictureTile[] = [picture("p1"), picture("p2")],
) {
  const openedChapters: string[] = [];
  const mounted = mountWithTranslator(PictureStrip, {
    pictures,
    look: "none" as const,
    newPictureIds: new Set<string>(),
    selection: NO_SELECTION,
    mousePointer: true,
    onSelectionChange: () => undefined,
    onRemove: () => undefined,
    onRemoveGroup: () => undefined,
    onShiftGroup: () => undefined,
    onMoveGroup: () => undefined,
    onOpen: () => undefined,
    onView: () => undefined,
    suppressCards: true,
    chapters,
    onOpenChapter: (pictureId: string) => openedChapters.push(pictureId),
  });
  destroy = mounted.destroy;
  return { target: mounted.target, openedChapters };
}

describe("PictureStrip: trip chapters", () => {
  it("shows a chapter tile right before its anchor picture", () => {
    const { target } = mountStrip([chapter()]);

    const tiles = Array.from(target.querySelectorAll(".strip > li"));
    const chapterIndex = tiles.findIndex((li) => li.querySelector(".chip") !== null);
    const anchorIndex = tiles.findIndex(
      (li) => li.querySelector('[data-picture-id="p2"]') !== null,
    );

    expect(chapterIndex).toBeGreaterThanOrEqual(0);
    expect(chapterIndex).toBe(anchorIndex - 1);
  });

  it("omits a hidden automatic chapter from the strip entirely", () => {
    const { target } = mountStrip([chapter({ hidden: true })]);

    expect(target.querySelector(".chip")).toBeNull();
  });

  it("opens the chapter's sheet when its tile is tapped", () => {
    const { target, openedChapters } = mountStrip([chapter()]);

    target.querySelector<HTMLButtonElement>(".chip")?.click();

    expect(openedChapters).toEqual(["p2"]);
  });
});

describe("PictureStrip: tile stamps", () => {
  const takenAt = (id: string, capturedAt: string): PictureTile => ({ ...picture(id), capturedAt });
  const stamps = (target: HTMLElement) =>
    [...target.querySelectorAll(".date")].map((date) => date.textContent.trim());

  it("shows the date only on the first tile and where the day changes", () => {
    const { target } = mountStrip(
      [],
      [
        takenAt("a", "2025-07-01T10:00:00Z"),
        takenAt("b", "2025-07-01T11:00:00Z"),
        takenAt("c", "2025-07-02T10:00:00Z"),
      ],
    );

    expect(stamps(target)).toEqual(["01.07.2025", "", "02.07.2025"]);
  });

  it("shows each tile's time when all pictures share one day", () => {
    const { target } = mountStrip(
      [],
      [takenAt("a", "2025-07-01T10:00:00Z"), takenAt("b", "2025-07-01T11:30:00Z")],
    );

    expect(stamps(target).every((stamp) => /\d:\d\d/.test(stamp))).toBe(true);
    expect(new Set(stamps(target)).size).toBe(2);
  });
});
