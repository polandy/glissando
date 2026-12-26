import { describe, expect, it } from "vitest";
import type { StoredPicture, StoredSlideshow } from "../library/stored-slideshow";
import { readServerDocument, serverDocumentFor, storedSlideshowFrom } from "./server-document";
import { ASSET_A, readFails, slideshow, withFirstPicture } from "./server-document-fixtures";
import { SLIDESHOW_KIND } from "./slideshow-kind";

const HASH = "a1".repeat(32);

/** The fixture slideshow, every picture the file `HASH` stored on the server. */
const storedOnServer: StoredSlideshow = {
  ...slideshow,
  pictures: slideshow.pictures.map(({ immichAssetId: _linked, ...picture }) => ({
    ...picture,
    id: `stored-${HASH}`,
  })),
};

/** The document's JSON with `change` applied to its first picture, a stored one. */
function withStoredPicture(change: Record<string, unknown>): unknown {
  return withFirstPicture({ immichAssetId: undefined, storedPicture: { sha256: HASH }, ...change });
}

/** The document's JSON with no pictures. */
function withoutPictures(): unknown {
  const written = serverDocumentFor(slideshow);
  return { ...written, slideshow: { ...written.slideshow, pictures: [] } };
}

describe("a picture stored on the server", () => {
  it("reads and writes a picture stored on the server", () => {
    const written = serverDocumentFor(storedOnServer);

    expect(written.slideshow.pictures[0]).toEqual({
      capturedAt: "2025-09-30T10:00:00Z",
      width: 3840,
      height: 2160,
      fileName: "a.jpg",
      caption: "Am Steg",
      storedPicture: { sha256: HASH },
      colours: { veil: "#404040", accent: "#C0C0C0" },
    });
    const read = readServerDocument(JSON.parse(JSON.stringify(written)));
    expect(read).toEqual(written);
    expect(storedSlideshowFrom(slideshow.id, read)).toEqual(storedOnServer);
  });

  it("refuses a picture with both or neither source", () => {
    expect(readFails(withStoredPicture({ immichAssetId: ASSET_A }))).toContain(
      "slideshow.pictures[0]: expected immichAssetId or storedPicture, not both, got",
    );
    expect(readFails(withStoredPicture({ storedPicture: undefined }))).toContain(
      "slideshow.pictures[0].immichAssetId: expected",
    );
  });

  it.each(["", "a1", "A1".repeat(32), "../".repeat(22), 7])(
    "refuses %j as a stored picture's hash",
    (sha256) => {
      expect(readFails(withStoredPicture({ storedPicture: { sha256 } }))).toContain(
        "slideshow.pictures[0].storedPicture.sha256: expected 64 lower-case hex digits",
      );
    },
  );

  it("refuses an unknown key beside a stored picture's hash", () => {
    const storedPicture = { sha256: HASH, bytes: 10 };
    expect(readFails(withStoredPicture({ storedPicture }))).toContain(
      "slideshow.pictures[0].storedPicture.bytes: expected one of sha256",
    );
  });

  it.each([
    ["video", { file: "videos/clip-1.mp4", mimeType: "video/mp4" }],
    ["focus", { focus: { kind: "scenery" }, detector: 4 }],
    ["place", { name: "Wien", latitude: 48.2085, longitude: 16.3721 }],
  ])("refuses a stored picture's %s and never writes one", (key, value) => {
    expect(readFails(withStoredPicture({ [key]: value }))).toContain(
      `slideshow.pictures[0].${key}: expected one of`,
    );
    const [first] = storedOnServer.pictures;
    const carrying = { ...first, [key]: value } as StoredPicture;
    const [written] = serverDocumentFor({ ...storedOnServer, pictures: [carrying] }).slideshow
      .pictures;
    expect(written).toHaveProperty("storedPicture");
    expect(written).not.toHaveProperty(key);
  });

  it("reads an empty picture list for a link copy only", () => {
    const { slideshow: read } = readServerDocument(withoutPictures(), SLIDESHOW_KIND.linkCopy);
    expect(read.title).toBe("Herbst in Wien");
    expect(read.pictures).toEqual([]);
    expect(readFails(withoutPictures())).toBe(
      "slideshow.pictures: expected at least one picture, got []",
    );
  });
});
