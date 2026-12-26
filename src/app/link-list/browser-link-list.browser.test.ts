import { expect, it } from "vitest";
import { createStorageLinkCopies } from "../../server-library/link-copies";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { FakeReachability } from "../server-library/testing/fake-reachability";
import { FakeShareLinkApi } from "../share-link/testing/fake-share-link-api";
import { createMemoryStorage } from "../testing/memory-storage";
import { browserLinkListSession } from "./browser-link-list";
import { AUTUMN, FakeLinkListApi, LAKE } from "./testing/fake-link-list-api";

const madeHere = (copyId: string) => ({
  copyId,
  madeAt: "2026-12-03T09:30:00.000Z",
  finished: true,
});

it("marks this browser's own links and forgets a copy whose link was turned off, alone", async () => {
  const copies = createStorageLinkCopies(createMemoryStorage(), () => undefined);
  copies.set("show-1", madeHere(LAKE.id));
  copies.set("show-2", madeHere("another-copy"));
  const session = browserLinkListSession(window, {
    listApi: new FakeLinkListApi([LAKE, AUTUMN]),
    shareApi: new FakeShareLinkApi(LAKE.id, LAKE.share),
    copies,
    reachability: new FakeReachability(),
    scheduler: new FakeScheduler(),
    onError: () => undefined,
    log: () => undefined,
  });
  await session.open();
  const [lake, autumn] = session.state.links ?? [];
  expect([lake?.fromThisDevice, autumn?.fromThisDevice]).toEqual([true, false]);
  expect(lake?.url).toBe(`${window.location.origin}/s/${LAKE.share.token}`);
  if (lake === undefined) throw new Error("the list is empty");

  session.askTurnOff(lake);
  expect(await session.turnOff()).toBe(true);

  expect(copies.slideshowIds()).toEqual(["show-2"]);
  session.dispose();
});
