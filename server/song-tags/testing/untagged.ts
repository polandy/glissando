import { createMemoryMusicFileStore, type ByteRange } from "../../music-files";
import { withoutSongTags } from "../without-song-tags";
import { join } from "./song-bytes";

/** The bytes of a read file. */
export async function collected(
  chunks: AsyncIterable<Uint8Array> | undefined,
): Promise<Uint8Array> {
  if (chunks === undefined) throw new Error("the store has no such file");
  const parts: Uint8Array[] = [];
  for await (const chunk of chunks) parts.push(chunk);
  return join(...parts);
}

/** `file` as a store without song tags answers it. */
export async function untagged(file: Uint8Array, range?: ByteRange): Promise<Uint8Array> {
  const store = createMemoryMusicFileStore();
  const { hash } = store.putSync(file);
  return collected(await withoutSongTags(store).read(hash, range));
}
