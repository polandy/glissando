import type { BuildInfo } from "../settings/build-info";
import type { KeyValueStorage } from "../storage/storage-port";
import { publishedVersions, whatsNewToShow, type ShownVersion } from "./whats-new-to-show";
import { whatsNewNotice, type WhatsNewNotice } from "./whats-new-view";
import { compareVersions, isVersion, type WhatsNewFile } from "./whatsnew-file";

const SEEN_KEY = "glissando.whatsNewSeen";
/** Whether there is news, and what is stored, is the same in every language. */
const ANY_LANGUAGE = "";

export interface WhatsNewPorts {
  readonly storage: KeyValueStorage;
  readonly build: BuildInfo;
  /** null when the file could not be read. */
  readonly file: WhatsNewFile | null;
  readonly log: (error: unknown) => void;
}

/** What is new in the running version, and whether this device has seen it (docs/dev/app/WHATSNEW_SCREEN.md). */
export class WhatsNew {
  readonly #ports: WhatsNewPorts;
  /** As stored when the app started: what the notice's words go by. */
  readonly #seen: string | null;
  #unseen = $state(false);
  #announced = false;

  constructor(ports: WhatsNewPorts) {
    this.#ports = ports;
    this.#seen = ports.storage.getItem(SEEN_KEY);
    const decision = whatsNewToShow(this.#input(ANY_LANGUAGE));
    if (decision.show) {
      // Where the storage takes no write, the notice would return on every start.
      this.#unseen = this.#seen !== null && this.#store(this.#seen);
    } else if (decision.storeNow !== null) {
      this.#store(decision.storeNow);
    }
  }

  get build(): BuildInfo {
    return this.#ports.build;
  }

  /** The notice is due: neither closed nor its full list opened yet. */
  get unseen(): boolean {
    return this.#unseen;
  }

  /** The notice's words, also once it is seen; null when this start brought no news. */
  notice(language: string): WhatsNewNotice | null {
    return whatsNewNotice(this.#input(language));
  }

  /** Everything new up to the running version, seen or not. */
  published(language: string): readonly ShownVersion[] {
    return publishedVersions(this.#input(language));
  }

  /** The person closed the notice or opened the full list. */
  markSeen(): void {
    if (!this.#unseen) return;
    this.#unseen = false;
    const { storage, build } = this.#ports;
    const stored = storage.getItem(SEEN_KEY);
    // Another tab may run a newer version already and have stored it.
    if (stored !== null && isVersion(stored) && compareVersions(stored, build.version) >= 0) return;
    this.#store(build.version);
  }

  /** True the first time only, so a screen reader hears of the news once per start. */
  takeAnnouncement(): boolean {
    const first = !this.#announced;
    this.#announced = true;
    return first;
  }

  #input(language: string) {
    const { file, build } = this.#ports;
    return { file, running: build.version, seen: this.#seen, language };
  }

  #store(version: string): boolean {
    try {
      this.#ports.storage.setItem(SEEN_KEY, version);
      return true;
    } catch (error) {
      this.#ports.log(error);
      return false;
    }
  }
}
