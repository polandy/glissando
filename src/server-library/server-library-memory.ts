/** The slice of Web Storage the memory needs; the app's `KeyValueStorage` satisfies it. */
type MemoryStorage = Pick<Storage, "getItem" | "setItem">;

/** The store a slideshow lives in (`docs/dev/SERVER_LIBRARY.md`). */
export const SERVER_HOME = "server";
export type SlideshowHome = "device" | typeof SERVER_HOME;

const SLIDESHOW_HOMES: readonly SlideshowHome[] = ["device", SERVER_HOME];

/** What a server slideshow's card shows without its cover, kept for when the server is away. */
export interface ServerSlideshowCard {
  readonly id: string;
  readonly title: string;
  readonly pictureCount: number;
  readonly durationSeconds: number;
  readonly durationApproximate?: boolean | undefined;
  readonly hasMusic: boolean;
}

/** Whether it was on and the last list's cards; fail-soft, refused storage remembers nothing. */
export interface ServerLibraryMemory {
  wasOn(): boolean;
  rememberOn(on: boolean): void;
  cards(): readonly ServerSlideshowCard[];
  rememberCards(cards: readonly ServerSlideshowCard[]): void;
  /** Where the wizard puts a new slideshow at first: the last choice, this device by default. */
  newSlideshowHome(): SlideshowHome;
  rememberNewSlideshowHome(home: SlideshowHome): void;
}

const MEMORY_KEY = "glissando.serverLibrary";
const NEW_SLIDESHOW_HOME_KEY = "glissando.newSlideshowHome";

interface Remembered {
  readonly on: boolean;
  readonly cards: readonly ServerSlideshowCard[];
}

const NOTHING_REMEMBERED: Remembered = { on: false, cards: [] };

function isCard(value: unknown): value is ServerSlideshowCard {
  if (typeof value !== "object" || value === null) return false;
  const card = value as Record<string, unknown>;
  return (
    typeof card["id"] === "string" &&
    typeof card["title"] === "string" &&
    typeof card["pictureCount"] === "number" &&
    typeof card["durationSeconds"] === "number" &&
    typeof card["hasMusic"] === "boolean"
  );
}

function parseRemembered(text: string | null): Remembered {
  if (text === null) return NOTHING_REMEMBERED;
  const value: unknown = JSON.parse(text);
  if (typeof value !== "object" || value === null) return NOTHING_REMEMBERED;
  const { on, cards } = value as Record<string, unknown>;
  if (typeof on !== "boolean" || !Array.isArray(cards) || !cards.every(isCard)) {
    return NOTHING_REMEMBERED;
  }
  return { on, cards };
}

export function createStorageServerLibraryMemory(
  storage: MemoryStorage,
  log: (error: unknown) => void,
): ServerLibraryMemory {
  const read = (): Remembered => {
    try {
      return parseRemembered(storage.getItem(MEMORY_KEY));
    } catch (error) {
      log(error);
      return NOTHING_REMEMBERED;
    }
  };
  const write = (remembered: Remembered): void => {
    try {
      storage.setItem(MEMORY_KEY, JSON.stringify(remembered));
    } catch (error) {
      log(error);
    }
  };
  return {
    wasOn: () => read().on,
    rememberOn: (on) => write(on ? { ...read(), on } : NOTHING_REMEMBERED),
    cards: () => read().cards,
    rememberCards: (cards) => write({ ...read(), cards }),
    newSlideshowHome: () => {
      try {
        const stored = storage.getItem(NEW_SLIDESHOW_HOME_KEY);
        return SLIDESHOW_HOMES.find((home) => home === stored) ?? "device";
      } catch (error) {
        log(error);
        return "device";
      }
    },
    rememberNewSlideshowHome: (home) => {
      try {
        storage.setItem(NEW_SLIDESHOW_HOME_KEY, home);
      } catch (error) {
        log(error);
      }
    },
  };
}
