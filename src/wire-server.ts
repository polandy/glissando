import type { ImmichAvailability } from "./immich/immich-availability";
import type { ImmichClient } from "./immich/immich-client";
import type { ImmichPictureReaders } from "./import/immich-picture-source";
import type { FocusDetector } from "./library/focus-detector";
import type { LibraryStore } from "./library/library-store";
import type { Navigator } from "./app/navigation/navigator";
import type { Scheduler } from "./ui-kit/scheduler";
import { HttpServerLibraryClient } from "./server-library/http-server-library-client";
import { HttpShareLinkClient } from "./server-library/http-share-link-client";
import { HttpLinkCopyClient } from "./server-library/http-link-copy-client";
import { HttpLinkListClient } from "./server-library/http-link-list-client";
import { createStorageLinkCopies } from "./server-library/link-copies";
import { canvasPictureScaler } from "./html-export/browser/canvas-picture-scaler";
import { sha256 } from "./sample-music/sha256";
import { createServerLibrary, type ServerLibrary } from "./server-library/server-library";
import { createStorageServerLibraryMemory } from "./server-library/server-library-memory";
import {
  serverSlideshowSessions,
  type ServerSlideshowSessions,
} from "./app/server-library/server-slideshow-sessions";
import { browserLinkListSession } from "./app/link-list/browser-link-list";
import type { LinkListSession } from "./app/link-list/link-list-session";
import { startServerFocusPass } from "./app/focus/server-focus-pass";
import type { FocusPass } from "./library/focus-pass";

export interface ServerWiringPorts {
  readonly deviceStore: LibraryStore;
  readonly immichClient: ImmichClient;
  readonly immichAvailability: ImmichAvailability;
  readonly immichReaders: ImmichPictureReaders;
  /** The device pass's worker, shared through `serializeFocusDetector` (ADR-0041). */
  readonly focusDetector: FocusDetector;
  readonly navigator: Navigator;
  readonly scheduler: Scheduler;
  onShareTurnedOff(): void;
  newId(): string;
  now(): Date;
  log(error: unknown): void;
  reportError(error: unknown): void;
}

export interface ServerWiring {
  /** Its `createSlideshow` and `saveOnServer` also start the server focus pass. */
  readonly serverLibrary: ServerLibrary;
  /** The library without that start, for the add flow's session. */
  readonly serverLibraryForAdding: ServerLibrary;
  readonly serverFocusPass: FocusPass;
  readonly sessions: ServerSlideshowSessions;
  /** The settings' list of links to device slideshows (share_link/LINK_LIST.md). */
  newLinkListSession(): LinkListSession;
}

const HEX = 16;

/** `crypto.subtle` is missing over plain `http:` (share_link/DEVICE_COPY.md). */
async function sha256Hex(picture: Blob): Promise<string> {
  const digest = sha256(new Uint8Array(await picture.arrayBuffer()));
  return [...digest].map((byte) => byte.toString(HEX).padStart(2, "0")).join("");
}

/** Wires the self-hosted server library, its share and TV sessions and its focus pass. */
export function wireServer(window: Window, ports: ServerWiringPorts): ServerWiring {
  const { immichReaders, newId, now, log, reportError } = ports;
  // Same origin: the self-hosted Glissando routes ./api/library to its library service (ADR-0018).
  const api = {
    appUrl: new URL("./", window.location.href),
    fetch: window.fetch.bind(window),
  };
  const client = new HttpServerLibraryClient(api);
  const serverLibraryForAdding = createServerLibrary({
    client,
    immichAvailability: ports.immichAvailability,
    memory: createStorageServerLibraryMemory(window.localStorage, log),
    immich: immichReaders,
    deviceStore: ports.deviceStore,
    newId,
    now,
    log,
  });
  const shareApi = new HttpShareLinkClient(api);
  const linkListApi = new HttpLinkListClient(api);
  const copies = createStorageLinkCopies(window.localStorage, log);
  const { scheduler } = ports;
  const sessions = serverSlideshowSessions(window, {
    shareApi,
    slideshows: serverLibraryForAdding.store,
    deviceSlideshows: ports.deviceStore,
    linkCopy: {
      client: new HttpLinkCopyClient(api),
      music: client,
      scaler: canvasPictureScaler,
      hash: sha256Hex,
      store: ports.deviceStore,
      copies,
      now,
    },
    scheduler,
    navigator: ports.navigator,
    onTurnedOff: ports.onShareTurnedOff,
    onError: reportError,
    log,
  });
  const { serverFocusPass, serverLibrary } = startServerFocusPass({
    serverLibrary: serverLibraryForAdding,
    detector: ports.focusDetector,
    navigator: ports.navigator,
    immich: ports.immichClient,
    reportUnavailable: (kind) => immichReaders.reportUnavailable(kind),
    log,
    reportError,
  });
  const newLinkListSession = () =>
    browserLinkListSession(window, {
      listApi: linkListApi,
      reachability: sessions.reachability,
      onError: reportError,
      ...{ shareApi, copies, scheduler, log },
    });
  return {
    ...{ serverLibrary, serverLibraryForAdding, serverFocusPass },
    ...{ sessions, newLinkListSession },
  };
}
