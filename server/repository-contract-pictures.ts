import { expect, it } from "vitest";
import type { LibraryRepository, PictureRecord } from "./library-repository";
import { documentTitled } from "./repository-contract-fixtures";

const CREATED_AT = 1000;

function slideshowWithId(repository: LibraryRepository, id: string): void {
  repository.insertSlideshow({
    id,
    revision: 1,
    createdAt: CREATED_AT,
    document: documentTitled(id),
  });
}

const picture = (slideshowId: string, hashDigit: string, bytes: number): PictureRecord => ({
  slideshowId,
  sha256: hashDigit.repeat(64),
  bytes,
  createdAt: CREATED_AT,
});

/** The picture files a slideshow keeps for a link (ADR-0070). */
export function describePicturesContract(createRepository: () => LibraryRepository): void {
  it("lists and removes a slideshow's pictures", () => {
    const repository = createRepository();
    slideshowWithId(repository, "show-a");
    slideshowWithId(repository, "show-b");
    repository.insertPicture(picture("show-a", "1", 10));
    repository.insertPicture(picture("show-a", "2", 20));
    repository.insertPicture(picture("show-b", "1", 40));

    expect(repository.listPictures("show-a")).toEqual([
      picture("show-a", "1", 10),
      picture("show-a", "2", 20),
    ]);
    expect(repository.findPicture("show-b", "1".repeat(64))).toEqual(picture("show-b", "1", 40));
    expect(repository.findPicture("show-b", "2".repeat(64))).toBeUndefined();
    expect(repository.pictureBytesOf("show-a")).toBe(30);

    repository.deletePicture("show-a", "1".repeat(64));

    expect(repository.listPictures("show-a")).toEqual([picture("show-a", "2", 20)]);
    expect(repository.pictureBytesOf("show-a")).toBe(20);
    expect(repository.pictureBytesOf("show-c")).toBe(0);
  });

  it("deleting a slideshow removes its pictures", () => {
    const repository = createRepository();
    slideshowWithId(repository, "show-a");
    slideshowWithId(repository, "show-b");
    repository.insertPicture(picture("show-a", "1", 10));
    repository.insertPicture(picture("show-b", "1", 40));

    repository.deleteSlideshow("show-a");

    expect(repository.listPictures("show-b")).toEqual([picture("show-b", "1", 40)]);
    expect(repository.listPictures("show-a")).toEqual([]);
  });
}
