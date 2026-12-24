import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import type { SetAsideHandover } from "../import/set-aside-handover";
import { whenRendered } from "../testing/when-rendered";
import {
  mountWithSetAside,
  NOW,
  press,
  storedIds,
  stripLabels,
  TAKE_IN_S1,
  TAKE_IN_S2,
  whenStripHolds,
} from "./testing/set-aside-route-harness";
import { unmountRoute } from "./slideshow-route-harness";

afterEach(unmountRoute);

/** Resolves with the list's next change. */
const whenListChanges = (setAside: SetAsideHandover) =>
  new Promise<void>((resolve) => {
    let calls = 0;
    // The first call is the one `subscribe` makes itself.
    setAside.subscribe(() => {
      calls += 1;
      if (calls === 2) resolve();
    });
  });

const offeredIds = (setAside: SetAsideHandover) =>
  setAside.groupsOf("show").flatMap(({ pictures }) => pictures.map(({ id }) => id));

/** Resolves once the open sheet shows both pictures set aside, so their thumbnails are read. */
const whenSheetShowsBoth = async (target: HTMLElement) => {
  await whenRendered(target, "dialog[open] .group:nth-of-type(2) li:nth-child(2) img");
  await whenRendered(target, "dialog[open] .group:nth-of-type(3) li img");
};

describe("how taking in pictures the import set aside ends", () => {
  it("Rückgängig takes the picture out again and puts it back into the list, still claimed", async () => {
    const { target, store, toaster } = await mountWithSetAside();
    press(target, "Alle übernehmen");
    await whenStripHolds(target, 4);
    expect(toaster.current?.text).toBe("2 Bilder hinzugefügt");

    toaster.current?.action?.run();
    flushSync();

    expect(stripLabels(target)).toEqual(["1 01.07.2025", "2 03.07.2025"]);
    expect(target.textContent).toContain("2 Bilder beiseitegelegt");
    await store.deleteUnreferencedMedia(NOW);
    await expect(store.thumbnailBlob("s1")).resolves.toBeInstanceOf(Blob);
  });

  it("releases the claim once everything is taken in and can no longer be undone", async () => {
    const { target, store, toaster, setAside } = await mountWithSetAside();
    press(target, "Alle übernehmen");
    await whenStripHolds(target, 4);

    const release = store.releaseClaim.bind(store);
    const released = new Promise<readonly string[]>((resolve) => {
      store.releaseClaim = async (claimId) => {
        const storedBefore = await storedIds(store);
        await release(claimId);
        resolve(storedBefore);
      };
    });

    toaster.show({ text: "Etwas anderes", tone: "info" });

    // The stored slideshow must hold the pictures before nothing else protects them.
    expect(await released).toEqual(["a", "s1", "b", "s2"]);
    setAside.putBack("show", ["s1"]);
    expect(setAside.groupsOf("show")).toEqual([]);
  });

  it("keeps the claim while a later take-in can still be undone, though an earlier one has ended", async () => {
    const { target, store, toaster, setAside } = await mountWithSetAside();
    press(target, "Ansehen");
    press(target, TAKE_IN_S1);
    await whenStripHolds(target, 3);
    press(target, TAKE_IN_S2);
    // The second toast replaces the first, which ends the first take-in.
    await whenListChanges(setAside);
    await whenStripHolds(target, 4);

    toaster.act();
    flushSync();

    expect(target.textContent).toContain("1 Bild beiseitegelegt");
    expect(offeredIds(setAside)).toEqual(["s2"]);
    await store.deleteUnreferencedMedia(NOW);
    await expect(store.thumbnailBlob("s2")).resolves.toBeInstanceOf(Blob);
  });

  it("puts the pictures back into the list when the screen is left during a take-in", async () => {
    const { target, store, setAside } = await mountWithSetAside();
    press(target, "Ansehen");
    await whenSheetShowsBoth(target);
    const read = store.thumbnailBlob.bind(store);
    const { promise: gate, resolve: open } = Promise.withResolvers<undefined>();
    store.thumbnailBlob = async (id) => {
      await gate;
      return read(id);
    };
    press(target, TAKE_IN_S1);
    expect(offeredIds(setAside)).toEqual(["s2"]);

    unmountRoute();
    const changed = whenListChanges(setAside);
    open(undefined);
    await changed;

    expect(offeredIds(setAside)).toEqual(["s1", "s2"]);
    expect(await storedIds(store)).toEqual(["a", "b"]);
  });

  it("puts the pictures back into the list and reports the error when their files cannot be checked", async () => {
    const { target, store, errors, setAside } = await mountWithSetAside();
    press(target, "Ansehen");
    await whenSheetShowsBoth(target);
    const failure = new Error("the store cannot be read");
    store.thumbnailBlob = () => Promise.reject(failure);

    press(target, TAKE_IN_S1);
    expect(offeredIds(setAside)).toEqual(["s2"]);
    await whenListChanges(setAside);
    flushSync();

    expect(offeredIds(setAside)).toEqual(["s1", "s2"]);
    expect(target.textContent).toContain("2 Bilder beiseitegelegt");
    expect(errors).toEqual([failure]);
    expect(await storedIds(store)).toEqual(["a", "b"]);
  });
});
