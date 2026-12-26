import { describe, expect, it } from "vitest";
import { TrackedWork } from "./tracked-work";

function setUp() {
  const work = new TrackedWork();
  const seen: boolean[] = [];
  const stop = work.subscribe(() => seen.push(work.busy));
  return { work, seen, stop };
}

describe("TrackedWork", () => {
  it("is busy from the start of the work, before its first wait, until it ends", async () => {
    const { work, seen } = setUp();
    let busyInside = false;

    const outcome = await work.during(() => {
      busyInside = work.busy;
      return Promise.resolve("saved");
    });

    expect(outcome).toBe("saved");
    expect(busyInside).toBe(true);
    expect(seen).toEqual([false, true, false]);
  });

  it("stays busy until the last of two overlapping works ends", async () => {
    const { work } = setUp();
    const first = Promise.withResolvers<string>();
    const second = Promise.withResolvers<string>();
    const firstRun = work.during(() => first.promise);
    const secondRun = work.during(() => second.promise);

    first.resolve("first");
    await firstRun;
    expect(work.busy).toBe(true);

    second.resolve("second");
    await secondRun;
    expect(work.busy).toBe(false);
  });

  it("ends with work that fails, and passes the failure on", async () => {
    const { work, seen } = setUp();

    await expect(work.during(() => Promise.reject(new Error("full")))).rejects.toThrow("full");

    expect(seen).toEqual([false, true, false]);
  });

  it("tells an unsubscribed listener nothing more", async () => {
    const { work, seen, stop } = setUp();

    stop();
    await work.during(() => Promise.resolve());

    expect(seen).toEqual([false]);
  });
});
