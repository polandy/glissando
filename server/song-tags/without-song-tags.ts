import type { MusicFileStore } from "../music-files";
import { FLAC_MARKER, flacTagEdits } from "./flac-tags";
import { leadingId3Tags, trailingTags } from "./id3-tags";
import { MP4_FIRST_BOXES, mp4TagEdits } from "./mp4-tags";
import { OGG_MARKER, oggTagEdits } from "./ogg-tags";
import { rememberedEdits } from "./remembered-edits";
import { edited, latin1, songReader, upTo, type SongEdit, type SongReader } from "./song-edits";
import { isWave, waveTagEdits } from "./wave-tags";
import { isWebm, webmTagEdits } from "./webm-tags";

/** What tells the formats apart: a WAV's first twelve bytes. */
const SIGNATURE_BYTES = 12;
/** An Ogg song's edits hold the pages of its comments, a cover included. */
const MAX_REMEMBERED_BYTES = 16 * 1024 * 1024;

/**
 * The store, its songs read with their embedded tags blank (docs/dev/share_link/THE_LINK.md, Song
 * tags). A file keeps its length and its audio its place, so sizes and ranges stay true. A song read again is not
 * searched again, so one such store serves many requests.
 */
export function withoutSongTags(store: MusicFileStore): MusicFileStore {
  const editsOf = rememberedEdits(MAX_REMEMBERED_BYTES);
  return {
    ...store,
    async read(hash, range) {
      const size = await store.size(hash);
      if (size === undefined) return undefined;
      const edits = await editsOf(hash, () => tagEdits(songReader(store, hash, size)));
      const chunks = await store.read(hash, range);
      return chunks === undefined ? undefined : edited(chunks, range?.start ?? 0, edits);
    },
  };
}

async function tagEdits(file: SongReader): Promise<readonly SongEdit[]> {
  const leading = await leadingId3Tags(file);
  const trailing = await trailingTags(file, leading.end);
  const own = await ownTagEdits(upTo(file, trailing.start), leading.end);
  return [...leading.edits, ...own, ...trailing.edits];
}

/** The edits of the tags the song's own format holds. */
async function ownTagEdits(song: SongReader, start: number): Promise<readonly SongEdit[]> {
  const signature = await song.read(start, SIGNATURE_BYTES);
  const magic = latin1(signature.subarray(0, 4));
  if (magic === OGG_MARKER) return oggTagEdits(song, start);
  if (magic === FLAC_MARKER) return flacTagEdits(song, start);
  if (isWave(signature)) return waveTagEdits(song, start);
  if (isWebm(signature)) return webmTagEdits(song, start);
  return MP4_FIRST_BOXES.has(latin1(signature.subarray(4, 8))) ? mp4TagEdits(song, start) : [];
}
