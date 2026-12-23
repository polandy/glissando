import { FakeScheduler } from "../../../ui-kit/testing/fake-scheduler";
import { ShareLinkSession } from "../share-link-session";
import type { FakeShareLinkApi } from "./fake-share-link-api";

/** A session without clipboard or share sheet; an unexpected error fails the test. */
export function fakeShareLinkSession(api: FakeShareLinkApi): ShareLinkSession {
  return new ShareLinkSession("show", {
    api,
    origin: "https://photos.example.org",
    scheduler: new FakeScheduler(),
    now: () => 0,
    clipboard: null,
    shareSheet: null,
    openTab: () => {},
    onTurnedOff: () => {},
    log: () => {},
    onError: (error) => {
      throw error;
    },
  });
}
