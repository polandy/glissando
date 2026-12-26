import type { KeyValueStorage } from "../storage/storage-port";

/** An import that ended with its tab. */
export interface CutOffImport {
  /** The pictures and videos meant to come in. */
  readonly expected: number;
  /** How many of them the slideshow got. */
  readonly arrived: number;
  /** ISO 8601. */
  readonly startedAt: string;
}

/** The cut-off imports by slideshow, on this device, until the user has decided on them. */
export interface CutOffImports {
  /** How many pictures did not make it into the slideshow; 0 where no import was cut off. */
  missingFrom(slideshowId: string): number;
  /** Drops an import that misses no picture. */
  remember(slideshowId: string, cutOff: CutOffImport): void;
  forget(slideshowId: string): void;
  /** Called at once and with every change; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

const CUT_OFF_KEY = "glissando.cutOffImports";

type Remembered = ReadonlyMap<string, CutOffImport>;

function isCutOffImport(value: unknown): value is CutOffImport {
  return (
    typeof value === "object" &&
    value !== null &&
    "expected" in value &&
    typeof value.expected === "number" &&
    "arrived" in value &&
    typeof value.arrived === "number" &&
    "startedAt" in value &&
    typeof value.startedAt === "string"
  );
}

function parseRemembered(text: string | null): Remembered {
  if (text === null) return new Map();
  const value: unknown = JSON.parse(text);
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const entries = Object.entries(value).filter((entry): entry is [string, CutOffImport] =>
      isCutOffImport(entry[1]),
    );
    if (entries.length === Object.keys(value).length) return new Map(entries);
  }
  throw new Error(`${CUT_OFF_KEY} does not hold cut-off imports by slideshow id`);
}

const missing = ({ expected, arrived }: CutOffImport): number => expected - arrived;

/** Fail-soft: a broken or refused storage remembers nothing. */
export function createStorageCutOffImports(
  storage: KeyValueStorage,
  log: (error: unknown) => void,
): CutOffImports {
  const listeners = new Set<() => void>();
  const read = (): Remembered => {
    try {
      return parseRemembered(storage.getItem(CUT_OFF_KEY));
    } catch (error) {
      log(error);
      return new Map();
    }
  };
  const write = (remembered: Remembered): void => {
    try {
      storage.setItem(CUT_OFF_KEY, JSON.stringify(Object.fromEntries(remembered)));
    } catch (error) {
      log(error);
    }
    for (const listener of listeners) listener();
  };
  return {
    missingFrom: (slideshowId) => {
      const cutOff = read().get(slideshowId);
      return cutOff === undefined ? 0 : Math.max(0, missing(cutOff));
    },
    remember: (slideshowId, cutOff) => {
      if (missing(cutOff) > 0) write(new Map([...read(), [slideshowId, cutOff]]));
    },
    forget: (slideshowId) => {
      const remembered = read();
      if (!remembered.has(slideshowId)) return;
      write(new Map([...remembered].filter(([id]) => id !== slideshowId)));
    },
    subscribe: (listener) => {
      listeners.add(listener);
      listener();
      return () => listeners.delete(listener);
    },
  };
}
