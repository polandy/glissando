import { describe, expect, it } from "vitest";
import { MediaNotFoundError } from "../../library/library-store";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { slideshow } from "../../library/testing/library-store-contract";
import type { ClaimLocks } from "../import/claim-locks";
import { createStorageCutOffImports } from "../import/cut-off-imports";
import { FakeClaimLocks } from "../import/testing/fake-claim-locks";
import { createMemoryStorage } from "../testing/memory-storage";
import { startCleanUp } from "./start-clean-up";

const STARTED_AT = new Date("2026-10-08T12:00:00Z");
const TWO_DAYS_LATER = new Date("2026-10-10T12:00:00Z");

/** Resolves `cleaned` once the clean-up of unused stored pictures has run. */
class WatchedStore extends MemoryLibraryStore {
  readonly #cleaned = Promise.withResolvers<undefined>();
  readonly cleaned = this.#cleaned.promise;

  override async deleteUnreferencedMedia(now: Date): Promise<void> {
    await super.deleteUnreferencedMedia(now);
    this.#cleaned.resolve(undefined);
  }
}

/** A claim on one stored picture no slideshow uses, noted for `slideshowId` where given. */
async function setUp(slideshowId?: string) {
  const store = new WatchedStore();
  await store.saveSlideshow(slideshow({ id: "show" }));
  await store.claimMedia("claim", STARTED_AT, "not-joined");
  await store.putPicture("not-joined", { display: new Blob([]), thumbnail: new Blob([]) });
  if (slideshowId !== undefined) {
    await store.noteImport("claim", { slideshowId, expectedCount: 5, arrivedCount: 3 });
  }
  const errors: unknown[] = [];
  const cutOffImports = createStorageCutOffImports(createMemoryStorage(), (error) =>
    errors.push(error),
  );
  const start = async (claimLocks: ClaimLocks | null, now = STARTED_AT) => {
    startCleanUp({
      store,
      claimLocks,
      cutOffImports,
      now: () => now,
      reportError: (error) => errors.push(error),
    });
    await store.cleaned;
  };
  const claimIds = async () => (await store.listClaims()).map(({ id }) => id);
  return { store, cutOffImports, errors, start, claimIds };
}

describe("startCleanUp", () => {
  it("remembers a cut-off import whose lock is free and releases its claim", async () => {
    const { store, cutOffImports, errors, start, claimIds } = await setUp("show");

    await start(new FakeClaimLocks());

    expect(cutOffImports.missingFrom("show")).toBe(2);
    expect(await claimIds()).toEqual([]);
    await expect(store.pictureBlob("not-joined")).rejects.toBeInstanceOf(MediaNotFoundError);
    expect(errors).toEqual([]);
  });

  it("remembers one cut off longer ago than a claim lasts", async () => {
    const { cutOffImports, start } = await setUp("show");

    await start(new FakeClaimLocks(), TWO_DAYS_LATER);

    expect(cutOffImports.missingFrom("show")).toBe(2);
  });

  it("leaves an import that still holds its lock alone", async () => {
    const { store, cutOffImports, start, claimIds } = await setUp("show");
    const locks = new FakeClaimLocks();
    await locks.hold("claim");

    await start(locks);

    expect(await claimIds()).toEqual(["claim"]);
    expect((await store.pictureBlob("not-joined")).size).toBe(0);
    expect(cutOffImports.missingFrom("show")).toBe(0);
  });

  it("ignores claims without a slideshow", async () => {
    const { store, start, claimIds } = await setUp();

    await start(new FakeClaimLocks());

    expect(await claimIds()).toEqual(["claim"]);
    expect((await store.pictureBlob("not-joined")).size).toBe(0);
  });

  it("releases no claim early where the browser has no Web Locks", async () => {
    const { cutOffImports, start, claimIds } = await setUp("show");

    await start(null);

    expect(await claimIds()).toEqual(["claim"]);
    expect(cutOffImports.missingFrom("show")).toBe(0);
  });

  it("does not take an import for cut off that ended between the look and the lock", async () => {
    const { store, cutOffImports, start, claimIds } = await setUp("show");
    const locks = new FakeClaimLocks();
    const ifFree = locks.ifFree.bind(locks);
    locks.ifFree = async (claimId, action) => {
      await store.releaseClaim(claimId);
      await ifFree(claimId, action);
    };

    await start(locks);

    expect(await claimIds()).toEqual([]);
    expect(cutOffImports.missingFrom("show")).toBe(0);
  });

  it("still cleans up when the claims cannot be read, and reports it", async () => {
    const { store, errors, start } = await setUp("show");
    const failure = new Error("claims unreadable");
    store.listClaims = () => Promise.reject(failure);

    await start(new FakeClaimLocks());
    await Promise.resolve();

    expect(errors).toEqual([failure]);
  });
});
