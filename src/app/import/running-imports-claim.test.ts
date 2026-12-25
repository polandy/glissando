import { describe, expect, it } from "vitest";
import type { MediaClaim } from "../../library/library-store";
import { RefusingClaimLocks } from "./testing/fake-claim-locks";
import { createdFromTheFirst, finish, type Created } from "./testing/held-import";

const REFUSING_LOCKS = new RefusingClaimLocks();

/** The import's claim once it says that `arrivedCount` pictures are in. */
const claimWith = ({ store }: Pick<Created, "store">, arrivedCount: number) =>
  new Promise<MediaClaim>((resolve) => {
    const noteImport = store.noteImport.bind(store);
    const look = async () => {
      const claim = (await store.listClaims()).find((each) => each.arrivedCount === arrivedCount);
      if (claim !== undefined) resolve(claim);
    };
    store.noteImport = async (...note) => {
      await noteImport(...note);
      await look();
    };
    look().catch(() => undefined);
  });

describe("the claim of a running import", () => {
  it("says which slideshow it fills, how many pictures it expects and how many are in", async () => {
    const setup = await createdFromTheFirst();
    const { id: slideshowId } = setup.created;
    expect(await claimWith(setup, 1)).toMatchObject({ slideshowId, expectedCount: 3 });

    const second = claimWith(setup, 2);
    setup.release("early.jpg");

    expect(await second).toMatchObject({ slideshowId, expectedCount: 3 });
    await finish(setup);
  });

  it("expects no file that was skipped or is no picture", async () => {
    const setup = await createdFromTheFirst();
    const [first] = setup.created.pictures;
    setup.session.addPictures([
      new File(["notes"], "notes.txt", { type: "text/plain" }),
      Object.assign(new File(["middle.jpg"], first?.fileName ?? "", { type: "image/jpeg" }), {
        capturedAt: first?.capturedAt,
      }),
    ]);
    const all = claimWith(setup, 3);
    let last: Partial<MediaClaim> = {};
    const releaseClaim = setup.store.releaseClaim.bind(setup.store);
    setup.store.releaseClaim = async (claimId) => {
      last = (await setup.store.listClaims()).find(({ id }) => id === claimId) ?? last;
      await releaseClaim(claimId);
    };

    await finish(setup);

    await all;
    expect(last).toMatchObject({ expectedCount: 3, arrivedCount: 3 });
  });

  it("counts a picture as in only once the slideshow holds it", async () => {
    const setup = await createdFromTheFirst();
    await claimWith(setup, 1);
    const held: number[] = [];
    const noteImport = setup.store.noteImport.bind(setup.store);
    setup.store.noteImport = async (claimId, note) => {
      held.push((await setup.read()).pictures.length - note.arrivedCount);
      await noteImport(claimId, note);
    };

    await finish(setup);

    expect(held.length).toBeGreaterThan(0);
    expect(Math.min(...held)).toBeGreaterThanOrEqual(0);
  });

  it("is locked before it names the slideshow, and let go only after it is released", async () => {
    const setup = await createdFromTheFirst();
    const { id } = await claimWith(setup, 1);
    expect([...setup.locks.held]).toEqual([id]);
    const heldAtRelease: boolean[] = [];
    const releaseClaim = setup.store.releaseClaim.bind(setup.store);
    setup.store.releaseClaim = async (claimId) => {
      await releaseClaim(claimId);
      heldAtRelease.push(setup.locks.held.has(id));
    };

    await finish(setup);

    expect(heldAtRelease).toEqual([true]);
    expect(await setup.store.listClaims()).toEqual([]);
    expect([...setup.locks.held]).toEqual([]);
  });

  it("misses nothing once the import is stopped, and goes as it ends", async () => {
    const setup = await createdFromTheFirst();
    await claimWith(setup, 1);
    const stopped = new Promise<MediaClaim | undefined>((resolve) => {
      const noteImport = setup.store.noteImport.bind(setup.store);
      setup.store.noteImport = async (...note) => {
        await noteImport(...note);
        resolve((await setup.store.listClaims())[0]);
      };
    });

    setup.running.stop(setup.created.id);

    expect(await stopped).toMatchObject({ expectedCount: 1, arrivedCount: 1 });
    await finish(setup);
    expect(await setup.store.listClaims()).toEqual([]);
    expect([...setup.locks.held]).toEqual([]);
  });

  it("goes with its lock when the slideshow is deleted", async () => {
    const setup = await createdFromTheFirst();
    await claimWith(setup, 1);
    await setup.store.deleteSlideshow(setup.created.id);

    await setup.running.forget(setup.created.id);
    await finish(setup);

    const claims = await setup.store.listClaims();
    expect(claims.filter(({ slideshowId }) => slideshowId !== undefined)).toEqual([]);
    expect([...setup.locks.held]).toEqual([]);
  });

  it.each([
    { where: "the browser has no Web Locks", locks: null, logged: [] },
    { where: "the lock is refused", locks: REFUSING_LOCKS, logged: [REFUSING_LOCKS.refusal] },
  ])("names no slideshow where $where, and the import ends as ever", async ({ locks, logged }) => {
    const setup = await createdFromTheFirst(locks);
    const claims: MediaClaim[] = [];
    const releaseClaim = setup.store.releaseClaim.bind(setup.store);
    setup.store.releaseClaim = async (claimId) => {
      claims.push(...(await setup.store.listClaims()));
      await releaseClaim(claimId);
    };

    await finish(setup);

    expect(claims.map(({ slideshowId }) => slideshowId)).toEqual([undefined]);
    expect(await setup.store.listClaims()).toEqual([]);
    expect((await setup.read()).title).toBe("3 automatic");
    expect(setup.toasts).toEqual(["ready 3"]);
    expect(setup.errors).toEqual([]);
    expect(setup.logged).toEqual(logged);
  });
});
