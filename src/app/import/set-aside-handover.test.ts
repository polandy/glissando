import { describe, expect, it } from "vitest";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { storedPicture } from "../testing/picture-fixtures";
import type { SetAsideGroup } from "./picture-culling";
import { SetAsideHandover } from "./set-aside-handover";

const NOW = new Date("2026-10-08T12:00:00Z");
const SET_ASIDE: readonly SetAsideGroup[] = [
  { kind: "similar", keptId: "a", pictures: [storedPicture("s1")] },
  { kind: "blurry", pictures: [storedPicture("s2")] },
];

/** A handover holding s1 and s2, both stored, for "show-1". */
async function handedOver(store = new MemoryLibraryStore()) {
  for (const id of ["s1", "s2"]) {
    await store.putPicture(id, { display: new Blob([id]), thumbnail: new Blob([id]) });
  }
  const errors: unknown[] = [];
  const handover = new SetAsideHandover({
    store,
    newId: () => "claim-1",
    now: () => NOW,
    reportError: (error) => errors.push(error),
  });
  await handover.keep("show-1", SET_ASIDE);
  return { handover, store, errors };
}

/** Whether the store still has picture `id` once a clean-up ran. */
async function survivesCleanUp(store: MemoryLibraryStore, id: string): Promise<boolean> {
  await store.deleteUnreferencedMedia(NOW);
  return store.thumbnailBlob(id).then(
    () => true,
    () => false,
  );
}

describe("SetAsideHandover", () => {
  it("hands the pictures set aside to their slideshow and keeps them claimed", async () => {
    const { handover, store } = await handedOver();

    expect(handover.groupsOf("show-1")).toEqual(SET_ASIDE);
    expect(handover.groupsOf("other")).toEqual([]);
    expect(await survivesCleanUp(store, "s1")).toBe(true);
    expect(await survivesCleanUp(store, "s2")).toBe(true);
  });

  it("releases them when the list is forgotten", async () => {
    const { handover, store } = await handedOver();
    expect(await survivesCleanUp(store, "s1")).toBe(true);

    await handover.forget("show-1");

    expect(handover.groupsOf("show-1")).toEqual([]);
    expect(await survivesCleanUp(store, "s1")).toBe(false);
  });

  it("offers nothing and reports the failure when the pictures cannot be claimed", async () => {
    const store = new MemoryLibraryStore();
    const failure = new Error("the store is closed");
    store.claimMedia = () => Promise.reject(failure);
    const { handover, errors } = await handedOver(store);

    expect(errors).toEqual([failure]);
    expect(handover.groupsOf("show-1")).toEqual([]);
  });

  it("puts a picture taken in back where it was", async () => {
    const { handover } = await handedOver();

    handover.takeOut("show-1", ["s1"]);
    expect(handover.groupsOf("show-1")).toEqual([SET_ASIDE[1]]);
    handover.putBack("show-1", ["s1"]);

    expect(handover.groupsOf("show-1")).toEqual(SET_ASIDE);
  });
});
