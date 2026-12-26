import type { MusicFileStore } from "../music-files";
import { FLAC_MARKER, flacTagEdits } from "./flac-tags";
import { leadingId3Tags, trailingTags } from "./id3-tags";
import { MP4_FIRST_BOXES, mp4TagEdits } from "./mp4-tags";
import { OGG_MARKER, oggTagEdits } from "./ogg-tags";
import { edited, latin1, songReader, type SongEdit, type SongReader } from "./song-edits";
import { isWave, waveTagEdits } from "./wave-tags";
import { isWebm, webmTagEdits } from "./webm-tags";

/** What tells the formats apart: a WAV's first twelve bytes. */
const SIGNATURE_BYTES = 12;

/**
 * The store, its songs read with their embedded tags blank (docs/dev/share_link/THE_LINK.md, Song
 * tags). A file keeps its length and its audio its place, so sizes and ranges stay true.
 */
export function withoutSongTags(store: MusicFileStore): MusicFileStore {
  return {
    ...store,
    async read(hash, range) {
      const size = await store.size(hash);
      if (size === undefined) return undefined;
      const edits = await tagEdits(songReader(store, hash, size));
      const chunks = await store.read(hash, range);
      return chunks === undefined ? undefined : edited(chunks, range?.start ?? 0, edits);
    },
  };
}

async function tagEdits(song: SongReader): Promise<readonly SongEdit[]> {
  const { edits: leading, end: start } = await leadingId3Tags(song);
  const signature = await song.read(start, SIGNATURE_BYTES);
  const magic = latin1(signature.subarray(0, 4));
  if (magic === OGG_MARKER) return [...leading, ...(await oggTagEdits(song, start))];
  if (isWave(signature)) return [...leading, ...(await waveTagEdits(song, start))];
  if (isWebm(signature)) return [...leading, ...(await webmTagEdits(song, start))];
  if (MP4_FIRST_BOXES.has(latin1(signature.subarray(4, 8)))) {
    return [...leading, ...(await mp4TagEdits(song, start))];
  }
  const flac = magic === FLAC_MARKER ? await flacTagEdits(song, start) : [];
  return [...leading, ...flac, ...(await trailingTags(song, start))];
}
