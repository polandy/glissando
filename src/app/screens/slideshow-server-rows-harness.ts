import { ShareLinkSession } from "../share-link/share-link-session";
import { FakeShareLinkApi } from "../share-link/testing/fake-share-link-api";
import { FakeReachability } from "../server-library/testing/fake-reachability";
import { harness, TV_APP_ORIGIN } from "../tv-remote/tv-session-fixtures";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";

/** A server slideshow's share link, "Show on TV" and reach of the server. */
const SHOWN_ID = "server-show";

export function serverRows({ openedFrom = SHOWN_ID } = {}) {
  const shareLink = new ShareLinkSession(openedFrom, {
    api: new FakeShareLinkApi(openedFrom, null),
    origin: TV_APP_ORIGIN,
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
  const tv = harness({ openedFrom });
  const said: true[] = [];
  return {
    shareLink,
    deviceCopy: null,
    tv: tv.session,
    reachability: new FakeReachability(),
    sayNeedsServer: () => said.push(true),
    said,
    remote: tv,
  };
}
