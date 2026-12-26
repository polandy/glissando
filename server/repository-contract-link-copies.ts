import { expect, it } from "vitest";
import { SLIDESHOW_KIND, type SlideshowKind } from "../src/server-library/slideshow-kind";
import type { LibraryRepository } from "./library-repository";
import { OPENS_RECORDED_SINCE, slideshow, TOKEN_A, TOKEN_B } from "./repository-contract-fixtures";

const CREATED_BEFORE = 1000;
const EXPIRED_BEFORE = 5000;

const FIRST_DAY = Date.UTC(2026, 9, 1);
const NEXT_DAY = Date.UTC(2026, 9, 2);

/** Which link copies the clean-up may delete, and what the list of links reads (ADR-0070). */
export function describeLinkCopiesContract(createRepository: () => LibraryRepository): void {
  const outdated = (repository: LibraryRepository) =>
    repository.outdatedLinkCopies({ createdBefore: CREATED_BEFORE, expiredBefore: EXPIRED_BEFORE });
  const insert = (
    repository: LibraryRepository,
    id: string,
    createdAt: number,
    kind: SlideshowKind = SLIDESHOW_KIND.linkCopy,
  ) => repository.insertSlideshow({ ...slideshow(id, createdAt), kind });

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

  it("lists the link copies with a link, on or expired, newest link first, their picture bytes added up", () => {
    const repository = createRepository();
    insert(repository, "expired", 3);
    insert(repository, "on", 2);
    insert(repository, "without-link", 9);
    insert(repository, "ordinary", 9, SLIDESHOW_KIND.slideshow);
    const on = { token: TOKEN_A, createdAt: 20 };
    const expired = { token: TOKEN_B, createdAt: 10, expiresAt: 11 };
    repository.share("on", on);
    repository.share("expired", expired);
    repository.share("ordinary", { token: "token-ordinary", createdAt: 30 });
    const picture = (slideshowId: string, sha256: string, bytes: number) =>
      repository.insertPicture({ slideshowId, sha256, bytes, createdAt: 4 });
    picture("on", "hash-1", 100);
    picture("on", "hash-2", 23);
    picture("without-link", "hash-1", 5000);

    expect(repository.linkCopiesWithLink()).toEqual([
      { id: "on", document: slideshow("on", 2).document, pictureBytes: 123, share: on },
      {
        id: "expired",
        document: slideshow("expired", 3).document,
        pictureBytes: 0,
        share: expired,
      },
    ]);
  });

  it("lists of two links made at the same time the later one first", () => {
    const repository = createRepository();
    insert(repository, "second", 1);
    insert(repository, "first", 2);
    repository.share("first", { token: TOKEN_A, createdAt: 20 });
    repository.share("second", { token: TOKEN_B, createdAt: 20 });

    expect(repository.linkCopiesWithLink().map(({ id }) => id)).toEqual(["second", "first"]);
  });

  it("writes the day a link was last opened at most once per day", () => {
    const repository = createRepository();
    insert(repository, "copy", 1);
    insert(repository, "never-opened", 1);
    repository.share("copy", { token: TOKEN_A, createdAt: 2 });
    repository.share("never-opened", { token: TOKEN_B, createdAt: 2 });
    const openedDay = () => repository.shareOf("copy")?.lastOpenedDay;
    expect(openedDay()).toBeUndefined();

    expect(repository.noteShareOpened("copy", FIRST_DAY)).toBe(true);
    expect(repository.noteShareOpened("copy", FIRST_DAY)).toBe(false);
    expect(openedDay()).toBe(FIRST_DAY);

    expect(repository.noteShareOpened("copy", NEXT_DAY)).toBe(true);
    expect(openedDay()).toBe(NEXT_DAY);
    expect(repository.linkCopiesWithLink().map(({ share }) => share.lastOpenedDay)).toEqual([
      undefined,
      NEXT_DAY,
    ]);
  });

  it("keeps the day a link was last opened when its end date changes, and drops it with the link", () => {
    const repository = createRepository();
    insert(repository, "copy", 1);
    repository.share("copy", { token: TOKEN_A, createdAt: 2 });
    repository.noteShareOpened("copy", FIRST_DAY);

    repository.changeShareExpiry("copy", NEXT_DAY);
    expect(repository.shareOf("copy")).toEqual({
      token: TOKEN_A,
      createdAt: 2,
      expiresAt: NEXT_DAY,
      lastOpenedDay: FIRST_DAY,
    });

    repository.unshare("copy");
    repository.share("copy", { token: TOKEN_B, createdAt: 3 });
    expect(repository.shareOf("copy")).toEqual({ token: TOKEN_B, createdAt: 3 });
  });

  it("says since when it notes the days links are opened", () => {
    expect(createRepository().opensRecordedSince()).toBe(OPENS_RECORDED_SINCE);
  });
}
