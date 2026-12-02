import { describe, expect, it } from "vitest";
import { copyOfSlideshow } from "./slideshow-copy";
import { MAX_TITLE_LENGTH } from "./slideshow-edits";
import type { StoredSlideshow } from "./stored-slideshow";

const original: StoredSlideshow = {
  id: "show",
  title: "July 2025",
  createdAt: "2025-07-02T00:00:00Z",
  pictures: [
    {
      id: "p1",
      capturedAt: "2025-07-01T10:00:00Z",
      width: 100,
      height: 100,
      fileName: "p1.jpg",
      colours: { veil: "#404040", accent: "#C0C0C0" },
    },
  ],
  songs: [],
  secondsPerPicture: 7,
  ownOrder: true,
};

describe("copyOfSlideshow", () => {
  it("gets its own id, title and creation date and keeps everything else", () => {
    const copy = copyOfSlideshow(original, {
      id: "copy",
      title: "July 2025 copy",
      createdAt: "2025-08-01T00:00:00Z",
    });

    expect(copy).toEqual({
      ...original,
      id: "copy",
      title: "July 2025 copy",
      createdAt: "2025-08-01T00:00:00Z",
    });
  });

  it("shortens a title that would pass the title limit", () => {
    const copy = copyOfSlideshow(original, {
      id: "copy",
      title: "x".repeat(MAX_TITLE_LENGTH + 20),
      createdAt: original.createdAt,
    });

    expect(copy.title).toHaveLength(MAX_TITLE_LENGTH);
  });
});
