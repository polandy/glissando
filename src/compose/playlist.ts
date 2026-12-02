import { NO_BEATS, type MusicBeats } from "../beats";
import { MUSIC_FADE_OFF_MS, SEQUENCE_BETWEEN_SONGS } from "../library/own-music";
import type { StoredMusic, StoredSlideshow } from "../library/stored-slideshow";
import { MILLISECONDS_PER_SECOND } from "../player/slideshow";
import { excerptBeatsMs } from "./excerpt-beats";
import {
  AUTOMATIC_MUSIC_FADE_OUT_MS,
  automaticFadeInMs,
  musicExcerpt,
  musicExcerptMs,
  scaledFades,
  type MusicTiming,
} from "./music-excerpt";

/** An automatic fade on either side of a crossfade's join. */
export const CROSSFADE_MS = 3 * MILLISECONDS_PER_SECOND;

/** What the playlist is made of. */
export type Playlist = Pick<StoredSlideshow, "songs" | "betweenSongs" | "repeatMusic">;

/** Repeating the playlist never reaches the slideshow's end: every song's excerpt plays for 0 ms. */
export class PlaylistNeverFillsSlideshowError extends Error {
  override readonly name = "PlaylistNeverFillsSlideshowError";
}

/** The beats found so far per music id; a song absent was not listened to yet. */
export type SongBeats = ReadonlyMap<string, MusicBeats>;

/** Before any song was listened to. */
export const NO_SONG_BEATS: SongBeats = new Map();

/** A song as it plays: `atMs` in slideshow time, the rest in ms of its track. */
export interface PlaylistTrack extends MusicTiming {
  readonly song: StoredMusic;
  readonly atMs: number;
}

/** A song placed in the whole playlist, before the slideshow's end cuts it. */
export interface PlacedSong {
  readonly song: StoredMusic;
  readonly atMs: number;
  /** The fades over the whole excerpt, own or automatic, not yet scaled. */
  readonly fadeInMs: number;
  readonly fadeOutMs: number;
}

/** `minEndFadeMs` (a closing card's) raises the last track's fade-out to at least that. */
export function resolvePlaylist(
  playlist: Playlist,
  slideshowMs: number,
  minEndFadeMs?: number,
): PlaylistTrack[] {
  const tracks = placeSongs(repeatedPlaylist(playlist, slideshowMs)).filter(
    ({ atMs }) => atMs < slideshowMs,
  );
  return tracks.map(({ song, atMs, fadeInMs, fadeOutMs }, index) => {
    const excerpt = musicExcerpt(song);
    const endMs = Math.min(excerpt.endMs, excerpt.startMs + slideshowMs - atMs);
    const cutBySlideshowEnd = endMs < excerpt.endMs;
    const floorMs = index === tracks.length - 1 ? (minEndFadeMs ?? 0) : 0;
    const heardFadeOutMs = Math.max(
      cutBySlideshowEnd ? (song.fadeOutMs ?? AUTOMATIC_MUSIC_FADE_OUT_MS) : fadeOutMs,
      floorMs,
    );
    return {
      song,
      atMs,
      startMs: excerpt.startMs,
      endMs,
      ...scaledFades(endMs - excerpt.startMs, fadeInMs, heardFadeOutMs),
    };
  });
}

/** Grows by whole songs; throws `PlaylistNeverFillsSlideshowError` rather than loop forever. */
export function repeatedPlaylist(playlist: Playlist, slideshowMs: number): Playlist {
  const { songs, betweenSongs } = playlist;
  const onceThrough: Playlist = betweenSongs === undefined ? { songs } : { songs, betweenSongs };
  if (playlist.repeatMusic !== true || songs.length === 0) {
    return onceThrough;
  }
  const endAfterMs = (repeats: number): number => {
    const all = Array.from({ length: repeats }, () => songs).flat();
    // placeSongs never returns an empty list for a non-empty songs array.
    const last = placeSongs({ ...onceThrough, songs: all }).at(-1) as PlacedSong;
    return last.atMs + musicExcerptMs(last.song);
  };
  const firstEndMs = endAfterMs(1);
  const secondEndMs = endAfterMs(2);
  let repeats = 1;
  if (firstEndMs < slideshowMs) {
    const periodMs = endAfterMs(3) - secondEndMs;
    if (periodMs <= 0) {
      throw new PlaylistNeverFillsSlideshowError(
        `playlist: repeating its ${songs.length} song(s) never reaches ${slideshowMs} ms of music`,
      );
    }
    repeats = 2 + Math.max(0, Math.ceil((slideshowMs - secondEndMs) / periodMs));
  }
  return { ...onceThrough, songs: Array.from({ length: repeats }, () => songs).flat() };
}

/** Excerpts less the crossfades; absent without songs (ADR-0023). */
export function playlistMs(playlist: Playlist): number | undefined {
  const last = placeSongs(playlist).at(-1);
  return last === undefined ? undefined : last.atMs + musicExcerptMs(last.song);
}

/** Incoming song wins overlaps; `slideshowMs` reaches into repeats; absent with none (ADR-0023). */
export function playlistBeatsMs(
  playlist: Playlist,
  beats: SongBeats,
  slideshowMs?: number,
): readonly number[] | undefined {
  const placed = placeSongs(
    slideshowMs === undefined ? playlist : repeatedPlaylist(playlist, slideshowMs),
  );
  const perSong = placed.map(({ song, atMs }, index) => {
    const songBeatsMs = excerptBeatsMs(song, beats.get(song.id) ?? NO_BEATS);
    const nextAtMs = placed[index + 1]?.atMs ?? Number.POSITIVE_INFINITY;
    return songBeatsMs?.map((beatMs) => atMs + beatMs).filter((beatMs) => beatMs < nextAtMs);
  });
  if (perSong.every((songBeatsMs) => songBeatsMs === undefined)) {
    return undefined;
  }
  return perSong.flatMap((songBeatsMs) => songBeatsMs ?? []);
}

/** Overlaps are capped so no song outlasts the next and at most two sound at once. */
export function placeSongs({ songs, betweenSongs }: Playlist): PlacedSong[] {
  const crossfade = betweenSongs !== SEQUENCE_BETWEEN_SONGS;
  const placed: PlacedSong[] = [];
  let atMs = 0;
  let previousEndMs = 0;
  songs.forEach((song, index) => {
    const next = songs[index + 1];
    const joinsPrevious = crossfade && index > 0;
    const joinsNext = crossfade && next !== undefined;
    const fadeInMs = song.fadeInMs ?? (joinsPrevious ? CROSSFADE_MS : automaticFadeInMs(song));
    const fadeOutMs = song.fadeOutMs ?? (joinsNext ? CROSSFADE_MS : endFadeOutMs(song));
    placed.push({ song, atMs, fadeInMs, fadeOutMs });
    const excerptMs = musicExcerptMs(song);
    const endMs = atMs + excerptMs;
    const overlapMs =
      next === undefined || !joinsNext
        ? 0
        : Math.min(
            scaledFades(excerptMs, fadeInMs, fadeOutMs).fadeOutMs,
            endMs - previousEndMs,
            musicExcerptMs(next),
          );
    previousEndMs = endMs;
    atMs = endMs - overlapMs;
  });
  return placed;
}

/** A song's own end as in ADR-0009: long where the excerpt stops before the track's end. */
function endFadeOutMs(song: StoredMusic): number {
  return musicExcerpt(song).endMs < song.durationMs
    ? AUTOMATIC_MUSIC_FADE_OUT_MS
    : MUSIC_FADE_OFF_MS;
}
