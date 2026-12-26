import { describe, expect, it } from "vitest";
import { createMemoryPictureFileStore } from "./picture-files";
import { libraryHarness, sampleDocument } from "./testing/library-harness";
import { createLinkCopy, jpeg, sha256 } from "./testing/link-copy";
import { shareOf, SLIDESHOWS } from "./testing/shared-library";

const PICTURE = jpeg(1);

async function sharedCopy(library = libraryHarness()) {
  const id = await createLinkCopy(library, PICTURE);
  expect(library.send("POST", shareOf(id), { body: {} }).status).toBe(201);
  return { library, id };
}

describe("turning a link off", () => {
  it("turning off the link of a copy removes the copy and its files", async () => {
    const { library, id } = await sharedCopy();
    const other = await sharedCopy(library);
    expect(await library.pictureFiles.size(id, sha256(PICTURE))).toBe(PICTURE.byteLength);

    const answer = await library.sendLater("DELETE", shareOf(id));

    expect([answer.status, answer.text]).toEqual([204, ""]);
    expect(await library.pictureFiles.size(other.id, sha256(PICTURE))).toBe(PICTURE.byteLength);
    expect(library.send("GET", `${SLIDESHOWS}/${other.id}`).status).toBe(200);
    expect(library.send("GET", `${SLIDESHOWS}/${id}`).status).toBe(404);
    expect(library.repository.listPictures(id)).toEqual([]);
    expect(await library.pictureFiles.size(id, sha256(PICTURE))).toBeUndefined();
  });

  it("turning off the link of an ordinary slideshow keeps the slideshow", () => {
    const library = libraryHarness();
    const id = library.create();
    library.send("POST", shareOf(id), { body: {} });

    expect(library.send("DELETE", shareOf(id)).status).toBe(204);

    const read = library.send("GET", `${SLIDESHOWS}/${id}`);
    expect(read.json["document"]).toEqual(sampleDocument());
    expect(read.json["share"]).toBeNull();
  });

  it("keeps a copy that has no link, answering 404 notShared", async () => {
    const library = libraryHarness();
    const id = await createLinkCopy(library, PICTURE);

    const answer = await library.sendLater("DELETE", shareOf(id));

    expect([answer.status, answer.json["error"]]).toEqual([404, "notShared"]);
    expect(library.send("GET", `${SLIDESHOWS}/${id}`).status).toBe(200);
    expect(await library.pictureFiles.size(id, sha256(PICTURE))).toBe(PICTURE.byteLength);
  });

  it("restarts the grace period of music only the copy named", async () => {
    const { library, id } = await sharedCopy();
    const musicId = library.uploadMusic();
    const { document } = library.repository.findSlideshow(id) ?? {};
    if (document === undefined) throw new Error("the copy is missing");
    const { songs } = sampleDocument("Song", musicId).slideshow;
    library.repository.updateSlideshow(id, 3, {
      ...document,
      slideshow: { ...document.slideshow, songs },
    });
    library.advanceClock(1000);

    await library.sendLater("DELETE", shareOf(id));

    expect(library.repository.findMusic(musicId)?.uploadedAt).toBe(library.now());
  });

  it("answers 204 and logs the copy whose files could not be deleted", async () => {
    const pictureFiles = {
      ...createMemoryPictureFileStore(),
      deleteSlideshow: () => Promise.reject(new Error("disk is read-only")),
    };
    const { library, id } = await sharedCopy(libraryHarness(pictureFiles));

    expect((await library.sendLater("DELETE", shareOf(id))).status).toBe(204);

    expect(library.send("GET", `${SLIDESHOWS}/${id}`).status).toBe(404);
    expect(library.logged).toContain(
      `picture files of slideshow ${id} not deleted: Error: disk is read-only`,
    );
  });
});
