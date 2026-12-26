/** The slice of Web Storage the memory needs. */
type CopiesStorage = Pick<Storage, "getItem" | "setItem">;

/** The copy of one device slideshow on the Glissando server. */
export interface LinkCopyEntry {
  /** The server's id of the copy. */
  readonly copyId: string;
  /** ISO 8601: when its document was last sent, or, until then, when it was created. */
  readonly madeAt: string;
  /** False until the document naming every picture was sent. */
  readonly finished: boolean;
}

/** Which device slideshow has a link copy; refused storage remembers nothing. */
export interface LinkCopies {
  get(slideshowId: string): LinkCopyEntry | undefined;
  set(slideshowId: string, entry: LinkCopyEntry): void;
  remove(slideshowId: string): void;
  /** The slideshows with an entry. */
  slideshowIds(): string[];
}

/** The slideshow on this device whose copy `copyId` is; undefined for a copy made elsewhere. */
export function slideshowOfCopy(copies: LinkCopies, copyId: string): string | undefined {
  return copies.slideshowIds().find((id) => copies.get(id)?.copyId === copyId);
}

const LINK_COPIES_KEY = "glissando.linkCopies";

type Entries = ReadonlyMap<string, LinkCopyEntry>;

function isEntry(value: unknown): value is LinkCopyEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry: Partial<Record<keyof LinkCopyEntry, unknown>> = value;
  return (
    typeof entry.copyId === "string" &&
    typeof entry.madeAt === "string" &&
    typeof entry.finished === "boolean"
  );
}

/** The readable entries of the stored JSON map; a broken one counts as absent. */
function parseEntries(text: string | null): Entries {
  const value: unknown = text === null ? null : JSON.parse(text);
  if (typeof value !== "object" || value === null || Array.isArray(value)) return new Map();
  return new Map(
    Object.entries(value).flatMap(([slideshowId, entry]: [string, unknown]) =>
      isEntry(entry) ? [[slideshowId, entry] as const] : [],
    ),
  );
}

export function createStorageLinkCopies(
  storage: CopiesStorage,
  log: (error: unknown) => void,
): LinkCopies {
  const read = (): Entries => {
    try {
      return parseEntries(storage.getItem(LINK_COPIES_KEY));
    } catch (error) {
      log(error);
      return new Map();
    }
  };
  const write = (entries: Entries): void => {
    try {
      storage.setItem(LINK_COPIES_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch (error) {
      log(error);
    }
  };
  return {
    get: (slideshowId) => read().get(slideshowId),
    set: (slideshowId, entry) => write(new Map(read()).set(slideshowId, entry)),
    remove: (slideshowId) => write(new Map([...read()].filter(([id]) => id !== slideshowId))),
    slideshowIds: () => [...read().keys()],
  };
}
