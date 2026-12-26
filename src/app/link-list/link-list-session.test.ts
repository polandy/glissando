import { describe, expect, it } from "vitest";
import { ServerLibraryNotFoundError } from "../../server-library/server-library-client";
import { COPIED_FEEDBACK_MS } from "../share-link/share-link-session";
import type { DeviceLink } from "./device-link";
import { SKELETON_AFTER_MS } from "./link-list-session";
import { AUTUMN, GARDEN, LAKE } from "./testing/fake-link-list-api";
import { linkListPorts } from "./testing/link-list-ports";

async function openedList(options: Parameters<typeof linkListPorts>[1] = {}) {
  const ports = linkListPorts([LAKE, AUTUMN, GARDEN], options);
  const session = ports.newSession();
  await session.open();
  const ids = () => session.state.links?.map(({ id }) => id);
  const link = (id: string): DeviceLink => {
    const found = session.state.links?.find((candidate) => candidate.id === id);
    if (found === undefined) throw new Error(`no link "${id}"`);
    return found;
  };
  return { ...ports, session, ids, link };
}

describe("reading the list of links", () => {
  it("shows the skeleton only once the reading takes 300 ms", async () => {
    const { api, scheduler, newSession } = linkListPorts([LAKE]);
    const release = api.hold();
    const session = newSession();
    const opening = session.open();

    scheduler.advance(SKELETON_AFTER_MS - 1);
    expect(session.state).toMatchObject({ links: null, skeletonShown: false });
    scheduler.advance(1);
    expect(session.state.skeletonShown).toBe(true);
    release();
    await opening;

    expect(session.state).toMatchObject({ skeletonShown: false, links: [{ id: "lake" }] });
  });

  it("says that a reading failed, logs why, and reads again when asked", async () => {
    const { api, logged, newSession } = linkListPorts([LAKE]);
    api.down = true;
    const session = newSession();
    await session.open();
    expect(session.state).toMatchObject({ links: null, readFailed: true, skeletonShown: false });
    expect(logged).toHaveLength(1);

    api.down = false;
    await session.read();

    expect(session.state).toMatchObject({ readFailed: false, links: [{ id: "lake" }] });
  });

  it("keeps the failure in view until a slow second reading shows its skeleton", async () => {
    const { api, scheduler, newSession } = linkListPorts([LAKE]);
    api.down = true;
    const session = newSession();
    await session.open();
    api.down = false;
    const release = api.hold();

    const again = session.read();
    expect(session.state.readFailed).toBe(true);
    scheduler.advance(SKELETON_AFTER_MS);
    expect(session.state).toMatchObject({ readFailed: false, skeletonShown: true });

    release();
    await again;
  });

  it("keeps the list without the server and reads it again once it answers", async () => {
    const { api, reachability, session, ids } = await openedList();

    reachability.set(false);
    expect(session.state.reachable).toBe(false);
    expect(ids()).toEqual(["lake", "autumn", "garden"]);
    expect(api.readings).toBe(1);

    api.links = [AUTUMN];
    reachability.set(true);
    await api.settled();
    await Promise.resolve();

    expect(api.readings).toBe(2);
    expect(ids()).toEqual(["autumn"]);
  });

  it("keeps the last list when a second reading fails", async () => {
    const { api, session, ids } = await openedList();
    api.down = true;

    await session.read();

    expect(session.state.readFailed).toBe(true);
    expect(ids()).toEqual(["lake", "autumn", "garden"]);
  });

  it("lets only the latest reading count", async () => {
    const { api, session, ids } = await openedList();
    const releaseFirst = api.hold();
    const first = session.read();
    api.hold()();
    api.links = [GARDEN];
    await session.read();

    releaseFirst();
    await first;

    expect(ids()).toEqual(["garden"]);
  });

  it("schedules, follows and tells nothing once it is closed", async () => {
    const { api, reachability, scheduler, newSession } = linkListPorts([LAKE]);
    const release = api.hold();
    const session = newSession();
    const opening = session.open();
    const told: unknown[] = [];
    session.subscribe((state) => told.push(state));

    session.dispose();
    release();
    await opening;
    reachability.set(false);
    reachability.set(true);

    expect(scheduler.pending).toBe(0);
    expect(api.readings).toBe(1);
    expect(told).toEqual([]);
  });
});

describe("copying a link", () => {
  it("copies the address and says so for two seconds", async () => {
    const { session, link, copied, scheduler } = await openedList();

    await session.copy(link("lake"));

    expect(copied).toEqual(["https://photos.example.org/s/token-of-lake"]);
    scheduler.advance(COPIED_FEEDBACK_MS - 1);
    expect(session.state.copiedId).toBe("lake");
    scheduler.advance(1);
    expect(session.state.copiedId).toBeNull();
  });

  it("gives the second of two copied links its own two seconds", async () => {
    const { session, link, scheduler } = await openedList();
    await session.copy(link("lake"));
    scheduler.advance(COPIED_FEEDBACK_MS - 1);

    await session.copy(link("autumn"));
    scheduler.advance(COPIED_FEEDBACK_MS - 1);

    expect(session.state.copiedId).toBe("autumn");
  });

  it("hands on a clipboard that refuses, without saying Copied", async () => {
    const { session, link, clipboard, errors } = await openedList();
    clipboard.failWith = new Error("denied");

    await session.copy(link("lake"));

    expect(errors).toEqual([clipboard.failWith]);
    expect(session.state.copiedId).toBeNull();
  });

  it("schedules nothing for a copy that lands after closing", async () => {
    const { session, link, scheduler } = await openedList();

    const copying = session.copy(link("lake"));
    session.dispose();
    await copying;

    expect(scheduler.pending).toBe(0);
  });
});

describe("turning a link off", () => {
  it("drops the link and this browser's memory of its copy", async () => {
    const { session, link, ids, api, remembered } = await openedList({ mine: ["lake", "autumn"] });
    session.askTurnOff(link("lake"));
    expect(session.state.confirming?.id).toBe("lake");

    expect(await session.turnOff()).toBe(true);

    expect(api.unshared).toEqual(["lake"]);
    expect(ids()).toEqual(["autumn", "garden"]);
    expect([...remembered]).toEqual(["autumn"]);
    expect(session.state).toMatchObject({ confirming: null, turningOff: false });
  });

  it("counts a link the server no longer has as off", async () => {
    const { session, link, ids, api, remembered } = await openedList({ mine: ["lake"] });
    session.askTurnOff(link("lake"));
    api.failWith = new ServerLibraryNotFoundError("DELETE");

    expect(await session.turnOff()).toBe(true);

    expect(ids()).toEqual(["autumn", "garden"]);
    expect([...remembered]).toEqual([]);
  });

  it("keeps the link and the memory when the server does not answer, and logs why", async () => {
    const { session, link, ids, api, remembered, logged } = await openedList({ mine: ["lake"] });
    session.askTurnOff(link("lake"));
    api.down = true;

    expect(await session.turnOff()).toBe(false);

    expect(ids()).toEqual(["lake", "autumn", "garden"]);
    expect([...remembered]).toEqual(["lake"]);
    expect(logged).toEqual([api.failWith]);
    expect(session.state).toMatchObject({ confirming: null, turningOff: false });
  });

  it("cannot be cancelled once the request is on its way", async () => {
    const { session, link, api } = await openedList();
    session.askTurnOff(link("lake"));
    session.cancelTurnOff();
    expect(session.state.confirming).toBeNull();

    session.askTurnOff(link("lake"));
    const release = api.hold();
    const turningOff = session.turnOff();
    session.cancelTurnOff();

    expect(session.state).toMatchObject({ confirming: { id: "lake" }, turningOff: true });
    release();
    await turningOff;
  });

  it("does not bring the link back with a reading asked for before", async () => {
    const { session, link, ids, api } = await openedList();
    const release = api.hold();
    const reading = session.read();
    api.hold()();
    session.askTurnOff(link("lake"));
    await session.turnOff();

    release();
    await reading;

    expect(ids()).toEqual(["autumn", "garden"]);
  });
});
