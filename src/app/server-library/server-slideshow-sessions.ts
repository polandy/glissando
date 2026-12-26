import { storedDuration } from "../../compose";
import { SlideshowNotFoundError, type LibraryStore } from "../../library/library-store";
import { MILLISECONDS_PER_SECOND } from "../../player";
import { createRemoteApi } from "../../remote-page/remote-stream";
import { browserNetworkStatus } from "../../immich/immich-availability";
import { HttpServerLibraryClient } from "../../server-library/http-server-library-client";
import { HttpTvClient } from "../../server-library/http-tv-client";
import type { Scheduler } from "../../ui-kit/scheduler";
import type { Navigator } from "../navigation/navigator";
import { openTvRemote } from "../navigation/open-tv-remote";
import { inBackground } from "../errors/background";
import { browserShareLinkDevice } from "../share-link/browser-share-link-device";
import { ShareLinkSession, type ShareLinkApi } from "../share-link/share-link-session";
import { copyShareLinkApi } from "../share-link/copy-share-link-api";
import { DeviceCopySession } from "../share-link/device-copy-session";
import {
  estimateLinkCopy,
  publishLinkCopy,
  type LinkCopyPorts,
} from "../../server-library/link-copy";
import {
  removeLeftLinkCopies,
  removeLinkCopy,
  type LinkCopyRemovalPorts,
} from "../../server-library/link-copy-removal";
import { ServerReachability, type Reachability } from "./server-reachability";
import { readTvCodeQuery } from "../tv-remote/tv-code";
import { TvRemoteHolder, type TvRemotes } from "../tv-remote/tv-remote-holder";
import { TvSession, type TvApi } from "../tv-remote/tv-session";
import type { TvSlideshowCard } from "../tv-remote/tv-session-state";
import { browserScreenAwakePorts, keepScreenAwake } from "../video-export/screen-awake";

export interface ServerSlideshowSessionPorts {
  readonly shareApi: ShareLinkApi;
  readonly slideshows: Pick<LibraryStore, "listSlideshows">;
  /** This device's slideshows, which a link reaches through a copy on the server. */
  readonly deviceSlideshows: Pick<LibraryStore, "getSlideshow">;
  readonly linkCopy: LinkCopyPorts;
  readonly scheduler: Scheduler;
  readonly navigator: Navigator;
  /** The share link was turned off and its sheet closed. */
  onTurnedOff(): void;
  onError(error: unknown): void;
  log(error: unknown): void;
}

/** The rows the Glissando server adds to a slideshow's screen, owned by the screen. */
export interface ServerSlideshowRows {
  /** The link; a device slideshow's is its copy's. */
  readonly shareLink: ShareLinkSession;
  /** A device slideshow's copy on the server; null for a server slideshow. */
  readonly deviceCopy: DeviceCopySession | null;
  /** "Show on TV"; null for a device slideshow. */
  readonly tv: TvSession | null;
  /** The link and the TV need the server. */
  readonly reachability: Reachability;
  /** Says so, for a press on a control that waits for it. */
  sayNeedsServer(): void;
}

/** The sheets a slideshow's info panel opens with a server: sharing by link, showing on a TV. */
export interface ServerSlideshowSessions {
  newShareLinkSession(slideshowId: string): ShareLinkSession;
  /** A device slideshow's link, through a copy on the server (share_link/DEVICE_COPY.md). */
  newDeviceCopySession(slideshowId: string): DeviceCopySession;
  newTvSession(slideshowId: string): TvSession;
  /** Turns off a deleted device slideshow's link and deletes its copy (share_link/DEVICE_COPY.md). */
  forgetDeviceLink(slideshowId: string): Promise<void>;
  readonly reachability: Reachability;
  /** The "Show on TV" sheet the TV's QR code opened the app with (`?tv=`); null without one. */
  readonly tvAtStart: TvSession | null;
  /** The TV a session handed over, and how its remote's screen reaches it. */
  readonly tvRemotes: TvRemotes;
}

/** The server's TV routes plus its slideshows as the sheet's cards, in the start screen's order. */
function browserTvApi(window: Window, ports: ServerSlideshowSessionPorts): TvApi {
  const client = new HttpTvClient({
    appUrl: new URL("./", window.location.href),
    fetch: window.fetch.bind(window),
  });
  return {
    claim: (code) => client.claim(code),
    show: (remoteSecret, slideshowId) => client.show(remoteSecret, slideshowId),
    disconnect: (remoteSecret) => client.disconnect(remoteSecret),
    listSlideshows: async () =>
      (await ports.slideshows.listSlideshows()).map((stored): TvSlideshowCard => {
        const duration = storedDuration(stored);
        return {
          id: stored.id,
          title: stored.title,
          pictureCount: stored.pictures.length,
          durationSeconds: duration.ms / MILLISECONDS_PER_SECOND,
          durationApproximate: duration.approximate,
        };
      }),
  };
}

function browserTvRemotes(window: Window, ports: ServerSlideshowSessionPorts): TvRemotes {
  const { scheduler, log } = ports;
  return {
    holder: new TvRemoteHolder(window.sessionStorage, log),
    scheduler,
    connect: (secret) =>
      createRemoteApi(secret, {
        openEventSource: (url) => new EventSource(url),
        fetch: window.fetch.bind(window),
        schedule: (run, delayMs) => {
          scheduler.after(delayMs, () => inBackground(run()));
        },
        reportError: log,
      }),
    now: () => window.performance.now(),
    keepScreenAwake: () =>
      keepScreenAwake(browserScreenAwakePorts(window.document, window.navigator, log)),
  };
}

/** The address the app was opened at, and the history that rewrites it. */
export interface StartAddress {
  readonly location: Pick<Location, "pathname" | "search" | "hash">;
  readonly history: Pick<History, "state" | "replaceState">;
}

/** Taken out of the address so neither reload nor sharing pairs again; a bad code opens empty. */
export function openTvAtStart(
  { location, history }: StartAddress,
  newSession: () => TvSession,
): TvSession | null {
  const query = readTvCodeQuery(location.search);
  if (query === null) return null;
  history.replaceState(history.state, "", `${location.pathname}${query.search}${location.hash}`);
  const session = newSession();
  session.open(query.code ?? "");
  return session;
}

function browserReachability(window: Window, ports: ServerSlideshowSessionPorts): Reachability {
  const client = new HttpServerLibraryClient({
    appUrl: new URL("./", window.location.href),
    fetch: window.fetch.bind(window),
  });
  return new ServerReachability({
    network: browserNetworkStatus(window),
    probe: () => client.discover(),
    scheduler: ports.scheduler,
    log: ports.log,
  });
}

/** Whether this device still stores the slideshow; one that cannot be read counts as stored. */
async function isStored(
  slideshows: ServerSlideshowSessionPorts["deviceSlideshows"],
  slideshowId: string,
): Promise<boolean> {
  try {
    await slideshows.getSlideshow(slideshowId);
    return true;
  } catch (error) {
    return !(error instanceof SlideshowNotFoundError);
  }
}

/** Also deletes, in the background, the copies of slideshows deleted while the server was away. */
export function serverSlideshowSessions(
  window: Window,
  ports: ServerSlideshowSessionPorts,
): ServerSlideshowSessions {
  const shareDevice = browserShareLinkDevice(window, ports.shareApi, ports.scheduler);
  const tvRemotes = browserTvRemotes(window, ports);
  const tvPorts = {
    api: browserTvApi(window, ports),
    origin: window.location.origin,
    holder: tvRemotes.holder,
    openRemote: (slideshowId: string) => openTvRemote(ports.navigator, slideshowId),
    onError: ports.onError,
    log: ports.log,
  };
  const linkSession = (slideshowId: string, api: ShareLinkApi) =>
    new ShareLinkSession(slideshowId, {
      ...shareDevice,
      api,
      onTurnedOff: ports.onTurnedOff,
      onError: ports.onError,
      log: ports.log,
    });
  const { linkCopy } = ports;
  const removal: LinkCopyRemovalPorts = {
    client: linkCopy.client,
    copies: linkCopy.copies,
    isStored: (slideshowId) => isStored(ports.deviceSlideshows, slideshowId),
    log: ports.log,
  };
  inBackground(removeLeftLinkCopies(removal));
  return {
    newShareLinkSession: (slideshowId) => linkSession(slideshowId, ports.shareApi),
    newDeviceCopySession: (slideshowId) =>
      new DeviceCopySession(
        slideshowId,
        linkSession(slideshowId, copyShareLinkApi(ports.shareApi, linkCopy.copies)),
        {
          slideshow: () => ports.deviceSlideshows.getSlideshow(slideshowId),
          publish: (stored, onProgress, signal) =>
            publishLinkCopy(stored, linkCopy, onProgress, signal),
          estimate: (stored) => estimateLinkCopy(stored, linkCopy.store),
          copies: linkCopy.copies,
          onError: ports.onError,
        },
      ),
    newTvSession: (slideshowId) => new TvSession(slideshowId, tvPorts),
    forgetDeviceLink: (slideshowId) => removeLinkCopy(slideshowId, removal),
    tvAtStart: openTvAtStart(window, () => new TvSession(null, tvPorts)),
    tvRemotes,
    reachability: browserReachability(window, ports),
  };
}
