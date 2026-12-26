import { HttpShareLinkClient } from "../../server-library/http-share-link-client";
import { estimateLinkCopy, publishLinkCopy } from "../../server-library/link-copy";
import { linkCopyHarness } from "../../server-library/testing/link-copy-harness";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { copyShareLinkApi } from "./copy-share-link-api";
import { DeviceCopySession, type DeviceCopyState } from "./device-copy-session";
import { ShareLinkSession } from "./share-link-session";

export const ORIGIN = "https://photos.example.org";

/** A device slideshow's link sessions on the real library service in-process. */
export async function deviceCopyHarness(slideshow: StoredSlideshow) {
  const copy = await linkCopyHarness(slideshow);
  const { ports, service } = copy;
  const shown = { slideshow };
  const turnedOff = { count: 0 };
  const errors: unknown[] = [];
  /** A new screen's sessions over the same server and memory, as opening the sheet later. */
  const sessions = () => {
    const link = new ShareLinkSession(slideshow.id, {
      api: copyShareLinkApi(new HttpShareLinkClient(copy.api), ports.copies),
      origin: ORIGIN,
      scheduler: new FakeScheduler(),
      now: () => service.now(),
      clipboard: null,
      shareSheet: null,
      openTab: () => {},
      onTurnedOff: () => (turnedOff.count += 1),
      onError: (error) => errors.push(error),
      log: () => {},
    });
    const session = new DeviceCopySession(slideshow.id, link, {
      slideshow: () => Promise.resolve(shown.slideshow),
      publish: (stored, onProgress, signal) => publishLinkCopy(stored, ports, onProgress, signal),
      estimate: (stored) => estimateLinkCopy(stored, ports.store),
      copies: ports.copies,
      onError: (error) => errors.push(error),
    });
    const steps: DeviceCopyState[] = [];
    session.subscribe((state) => steps.push(state));
    return { link, session, steps };
  };
  return { ...copy, ...sessions(), sessions, shown, turnedOff, errors };
}
