import { describe, expect, it } from "vitest";
import { createTabStorage } from "./testing/memory-tab-storage";
import { TvRemoteHolder, type HeldRemote } from "./tv-remote-holder";

const KEY = "glissando.tvRemote";
const REMOTE: HeldRemote = { secret: "s3cr3t", tvCode: "KXQM", slideshowId: "hike" };
const silent = () => {};

describe("the held TV remote", () => {
  it("keeps a remote across instances", () => {
    const storage = createTabStorage();

    new TvRemoteHolder(storage, silent).hold(REMOTE);

    expect(storage.getItem(KEY)).not.toBeNull();
    expect(new TvRemoteHolder(storage, silent).heldFor("hike")).toEqual(REMOTE);
    expect(new TvRemoteHolder(storage, silent).heldFor("july")).toBeNull();
  });

  it("forgets it on disconnect and when the session ended", () => {
    const storage = createTabStorage();
    const holder = new TvRemoteHolder(storage, silent);
    holder.hold(REMOTE);

    holder.forget("another secret");
    expect(holder.held).toEqual(REMOTE);
    holder.forget(REMOTE.secret);

    expect(holder.held).toBeNull();
    expect(storage.getItem(KEY)).toBeNull();
    expect(new TvRemoteHolder(storage, silent).held).toBeNull();
  });

  it.each([
    "not json",
    "null",
    "[]",
    "{}",
    JSON.stringify({ ...REMOTE, secret: 7 }),
    JSON.stringify({ secret: REMOTE.secret, tvCode: REMOTE.tvCode }),
    JSON.stringify({ ...REMOTE, tvCode: "" }),
  ])("reads a broken stored value as none: %s", (stored) => {
    const holder = new TvRemoteHolder(createTabStorage({ [KEY]: stored }), silent);

    expect(holder.held).toBeNull();
  });

  it("works for this page when the storage refuses", () => {
    const refused = new Error("quota");
    const logged: unknown[] = [];
    const refuse = (): never => {
      throw refused;
    };
    const holder = new TvRemoteHolder(
      { getItem: refuse, setItem: refuse, removeItem: refuse },
      (error) => logged.push(error),
    );

    holder.hold(REMOTE);

    expect(holder.held).toEqual(REMOTE);
    holder.forget(REMOTE.secret);
    expect(holder.held).toBeNull();
    expect(logged).toContain(refused);
  });

  it("tells every change to whoever listens, starting with what it holds", () => {
    const holder = new TvRemoteHolder(createTabStorage(), silent);
    const told: (HeldRemote | null)[] = [];
    const stop = holder.subscribe((held) => told.push(held));

    holder.hold(REMOTE);
    holder.forget(REMOTE.secret);
    stop();
    holder.hold(REMOTE);

    expect(told).toEqual([null, REMOTE, null]);
  });
});
