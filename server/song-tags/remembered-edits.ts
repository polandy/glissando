import type { SongEdit } from "./song-edits";

/** What an edit takes up beside its bytes, roughly. */
const EDIT_BYTES = 64;

const bytesOf = (edits: readonly SongEdit[]): number =>
  edits.reduce((sum, { bytes }) => sum + EDIT_BYTES + (bytes?.length ?? 0), 0);

type FindEdits = () => Promise<readonly SongEdit[]>;

/**
 * Remembers the edits found for the songs read last, up to `limitBytes` together. A hash names a
 * file's content, so its edits never change.
 */
export function rememberedEdits(
  limitBytes: number,
): (hash: string, find: FindEdits) => Promise<readonly SongEdit[]> {
  /** The song unused for the longest comes first. */
  const remembered = new Map<string, readonly SongEdit[]>();
  let total = 0;
  const forget = (hash: string, edits: readonly SongEdit[]) => {
    if (remembered.delete(hash)) total -= bytesOf(edits);
  };
  return async (hash, find) => {
    const edits = remembered.get(hash) ?? (await find());
    const bytes = bytesOf(edits);
    if (bytes > limitBytes) return edits;
    forget(hash, edits);
    remembered.set(hash, edits);
    total += bytes;
    for (const [oldest, itsEdits] of remembered) {
      if (total <= limitBytes) break;
      forget(oldest, itsEdits);
    }
    return edits;
  };
}
