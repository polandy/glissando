import { describe, expect, it } from "vitest";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { SlideshowEdit } from "./running-import";
import { arrival, createdFromTheFirst, fileNames, finish } from "./testing/held-import";

describe("RunningImports, its edits and its failure", () => {
  it("tells a screen that opens the edits still being stored, and no stored ones", async () => {
    const setup = await createdFromTheFirst();
    const { store, running, created } = setup;
    const write = store.updateSlideshowWith.bind(store);
    const writing = Promise.withResolvers<undefined>();
    store.updateSlideshowWith = async (id, edit) => {
      await writing.promise;
      return write(id, edit);
    };
    const early = arrival(running, created, "early.jpg");
    setup.release("early.jpg");
    await early;

    const told: SlideshowEdit[] = [];
    const unfollow = running.follow(created.id, (edit) => told.push(edit));
    const loaded = await setup.read();
    unfollow();

    expect(fileNames(loaded)).toEqual(["middle.jpg"]);
    const shown = told.reduce((show: StoredSlideshow, edit) => edit(show), loaded);
    expect(fileNames(shown)).toEqual(["early.jpg", "middle.jpg"]);

    writing.resolve(undefined);
    await finish(setup);
    const late: SlideshowEdit[] = [];
    running.follow(created.id, (edit) => late.push(edit));
    expect(late).toEqual([]);
  });

  it("ends a failed import with the end steps and the error, without the toast", async () => {
    const setup = await createdFromTheFirst();
    const failure = new Error("the disk is broken");
    const early = arrival(setup.running, setup.created, "early.jpg");
    setup.release("early.jpg");
    await early;
    setup.store.putPicture = () => Promise.reject(failure);

    await finish(setup);

    const slideshow = await setup.read();
    expect(fileNames(slideshow)).toEqual(["early.jpg", "middle.jpg"]);
    expect(slideshow.title).toBe("2 automatic");
    expect(setup.log).toEqual(["focus", "clean up"]);
    expect(setup.toasts).toEqual([]);
    expect(setup.errors).toEqual([expect.objectContaining({ cause: failure })]);
    expect(setup.running.busy).toBe(false);
  });
});
