import { storedDuration } from "../../compose";
import type { LibraryStore } from "../../library/library-store";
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
import { ServerReachability, type Reachability } from "./server-reachability";
import { readTvCodeQuery } from "../tv-remote/tv-code";
import { TvRemoteHolder, type TvRemotes } from "../tv-remote/tv-remote-holder";
import { TvSession, type TvApi } from "../tv-remote/tv-session";
import type { TvSlideshowCard } from "../tv-remote/tv-session-state";
import { browserScreenAwakePorts, keepScreenAwake } from "../video-export/screen-awake";

export interface ServerSlideshowSessionPorts {
  readonly shareApi: ShareLinkApi;
  readonly slideshows: Pick<LibraryStore, "listSlideshows">;
  readonly scheduler: Scheduler;
  readonly navigator: Navigator;
  /** The share link was turned off and its sheet closed. */
  onTurnedOff(): void;
  onError(error: unknown): void;
  log(error: unknown): void;
}

/** A server slideshow's info panel rows below the storage row, owned by its screen. */
export interface ServerSlideshowRows {
  readonly shareLink: ShareLinkSession;
  readonly tv: TvSession;
  /** Both need the server. */
  readonly reachability: Reachability;
}

/** The sheets a server slideshow's info panel opens: sharing by link and showing on a TV. */
export interface ServerSlideshowSessions {
  newShareLinkSession(slideshowId: string): ShareLinkSession;
  newTvSession(slideshowId: string): TvSession;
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
  return {
    newShareLinkSession: (slideshowId) =>
      new ShareLinkSession(slideshowId, {
        ...shareDevice,
        onTurnedOff: ports.onTurnedOff,
        onError: ports.onError,
        log: ports.log,
      }),
    newTvSession: (slideshowId) => new TvSession(slideshowId, tvPorts),
    tvAtStart: openTvAtStart(window, () => new TvSession(null, tvPorts)),
    tvRemotes,
    reachability: browserReachability(window, ports),
  };
}
