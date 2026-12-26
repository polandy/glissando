import type { HttpLinkListClient } from "../../server-library/http-link-list-client";
import { slideshowOfCopy, type LinkCopies } from "../../server-library/link-copies";
import type { Scheduler } from "../../ui-kit/scheduler";
import type { Reachability } from "../server-library/server-reachability";
import { browserShareLinkDevice } from "../share-link/browser-share-link-device";
import type { ShareLinkApi } from "../share-link/share-link-session";
import { LinkListSession } from "./link-list-session";

export interface LinkListWiring {
  readonly listApi: Pick<HttpLinkListClient, "list">;
  readonly shareApi: ShareLinkApi;
  /** This browser's memory of the copies it made. */
  readonly copies: LinkCopies;
  readonly reachability: Reachability;
  readonly scheduler: Scheduler;
  onError(error: unknown): void;
  log(error: unknown): void;
}

/** The settings' list of links in the browser the app runs in. */
export function browserLinkListSession(window: Window, wiring: LinkListWiring): LinkListSession {
  const { listApi, shareApi, copies, reachability, scheduler, onError, log } = wiring;
  const { origin, now, clipboard } = browserShareLinkDevice(window, shareApi, scheduler);
  return new LinkListSession({
    api: { list: () => listApi.list(), unshare: (copyId) => shareApi.unshare(copyId) },
    isFromThisDevice: (copyId) => slideshowOfCopy(copies, copyId) !== undefined,
    forget: (copyId) => {
      const slideshowId = slideshowOfCopy(copies, copyId);
      if (slideshowId !== undefined) copies.remove(slideshowId);
    },
    ...{ origin, now, clipboard, reachability, scheduler, onError, log },
  });
}
