import { expect, it } from "vitest";
import { SLIDESHOW_KIND, type SlideshowKind } from "../src/server-library/slideshow-kind";
import type { LibraryRepository } from "./library-repository";
import { slideshow } from "./repository-contract-fixtures";

const CREATED_BEFORE = 1000;
const EXPIRED_BEFORE = 5000;

/** Listing link copies, and which of them the clean-up may delete (ADR-0070). */
export function describeLinkCopiesContract(createRepository: () => LibraryRepository): void {
  const outdated = (repository: LibraryRepository) =>
    repository.outdatedLinkCopies({ createdBefore: CREATED_BEFORE, expiredBefore: EXPIRED_BEFORE });
  const insert = (
    repository: LibraryRepository,
    id: string,
    createdAt: number,
    kind: SlideshowKind = SLIDESHOW_KIND.linkCopy,
  ) => repository.insertSlideshow({ ...slideshow(id, createdAt), kind });

  it("lists the link copies alone when asked for them, newest first", () => {
    const repository = createRepository();
    insert(repository, "old-copy", 1);
    insert(repository, "ordinary", 2, SLIDESHOW_KIND.slideshow);
    insert(repository, "new-copy", 3);

    const listed = repository.listSlideshows(SLIDESHOW_KIND.linkCopy);

    expect(listed.map(({ id }) => id)).toEqual(["new-copy", "old-copy"]);
  });

  it("names the link copies without a link that are old enough, never an ordinary slideshow", () => {
    const repository = createRepository();
    insert(repository, "old-copy", CREATED_BEFORE - 1);
    insert(repository, "young-copy", CREATED_BEFORE);
    insert(repository, "old-slideshow", CREATED_BEFORE - 1, SLIDESHOW_KIND.slideshow);

    expect(outdated(repository)).toEqual(["old-copy"]);
  });

  it("names the link copies whose link expired long enough ago, whatever their age", () => {
    const repository = createRepository();
    const shared: [string, number | undefined, SlideshowKind][] = [
      ["expired", EXPIRED_BEFORE - 1, SLIDESHOW_KIND.linkCopy],
      ["just-expired", EXPIRED_BEFORE, SLIDESHOW_KIND.linkCopy],
      ["never-expires", undefined, SLIDESHOW_KIND.linkCopy],
      ["expired-slideshow", EXPIRED_BEFORE - 1, SLIDESHOW_KIND.slideshow],
    ];
    for (const [id, expiresAt, kind] of shared) {
      insert(repository, id, 1, kind);
      const link = { token: `token-${id}`, createdAt: 2 };
      repository.share(id, expiresAt === undefined ? link : { ...link, expiresAt });
    }

    expect(outdated(repository)).toEqual(["expired"]);
  });
}
