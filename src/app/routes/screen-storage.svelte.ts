import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { SlideshowEditor } from "../editing/slideshow-editor";
import type { Translator } from "../i18n/translator";
import { INFO_TONE, type Toaster } from "../toast/toaster";
import type { SlideshowStorage, StorageAction } from "../screens/view-models";
import type {
  ServerSlideshowRows,
  ServerSlideshowSessions,
} from "../server-library/server-slideshow-sessions";
import { slideshowStorage, type SlideshowHome, type StorageFacts } from "./slideshow-storage";

/** A copy to the other home, confirmed in its own sheet. */
export type StorageCopy = Exclude<StorageAction, "removeMissing">;

/** What the slideshow screen's storage and share rows need, fixed for the screen's lifetime. */
export interface ScreenStoragePorts {
  readonly home: SlideshowHome;
  readonly slideshowId: string;
  readonly sessions: Pick<
    ServerSlideshowSessions,
    "newShareLinkSession" | "newDeviceCopySession" | "newTvSession" | "reachability"
  >;
  readonly thumbnails: {
    /** Pictures Immich no longer has. */
    readonly missing: ReadonlySet<string>;
    missingCount(stored: StoredSlideshow): number;
  };
  /** Null until the slideshow loaded. */
  readonly editor: () => SlideshowEditor | null;
  readonly notices: { readonly toaster: Toaster; readonly translator: Translator };
}

/** Where the slideshow lives, its link and "Show on TV": the storage row's actions and sessions. */
export class ScreenStorage {
  /** The copy whose confirmation sheet is open. */
  confirmingCopy = $state<StorageCopy | null>(null);
  /** The link and, for a server slideshow, "Show on TV"; a device slideshow's link is its copy's. */
  readonly serverRows: ServerSlideshowRows;
  readonly #ports: ScreenStoragePorts;

  constructor(ports: ScreenStoragePorts) {
    this.#ports = ports;
    const { home, slideshowId, sessions } = ports;
    const { reachability } = sessions;
    const { toaster, translator } = ports.notices;
    const sayNeedsServer = () =>
      toaster.show({ text: translator.t("share.needsServer"), tone: INFO_TONE });
    if (home === "server") {
      this.serverRows = {
        shareLink: sessions.newShareLinkSession(slideshowId),
        deviceCopy: null,
        tv: sessions.newTvSession(slideshowId),
        reachability,
        sayNeedsServer,
      };
    } else {
      const deviceCopy = sessions.newDeviceCopySession(slideshowId);
      const shareLink = deviceCopy.link;
      this.serverRows = { shareLink, deviceCopy, tv: null, reachability, sayNeedsServer };
    }
  }

  /** The storage row as it shows `stored`. */
  of(stored: StoredSlideshow, facts: Omit<StorageFacts, "missingCount">): SlideshowStorage | null {
    const missingCount = this.#ports.thumbnails.missingCount(stored);
    return slideshowStorage(this.#ports.home, stored, { ...facts, missingCount });
  }

  readonly act = (action: StorageAction): void => {
    if (action === "removeMissing") {
      const editor = this.#ports.editor();
      for (const id of this.#ports.thumbnails.missing) editor?.remove(id);
    } else this.confirmingCopy = action;
  };

  readonly closeCopy = (): void => {
    this.confirmingCopy = null;
  };

  /** The screen closed. */
  dispose(): void {
    const { deviceCopy, shareLink, tv } = this.serverRows;
    if (deviceCopy === null) shareLink.dispose();
    else deviceCopy.dispose();
    tv?.dispose();
  }
}
