import { MILLISECONDS_PER_SECOND, type MusicTrack } from "./slideshow";

/** What the volume follows: a track without its source and place. */
export type MusicEnvelope = Pick<MusicTrack, "startMs" | "endMs" | "fadeInMs" | "fadeOutMs">;

/** What a placed track's volume follows. */
export type PlacedMusicEnvelope = MusicEnvelope & Pick<MusicTrack, "atMs">;

/** Pure in slideshow time, so play, pause and seek land on one envelope (ADR-0009). */
export function musicGainAt(music: MusicEnvelope, timeMs: number): number {
  const heardMs = music.endMs - music.startMs;
  if (timeMs < 0 || timeMs >= heardMs) {
    return 0;
  }
  const fadeInGain = music.fadeInMs > 0 ? timeMs / music.fadeInMs : 1;
  const fadeOutGain = music.fadeOutMs > 0 ? (heardMs - timeMs) / music.fadeOutMs : 1;
  return Math.min(1, fadeInGain, fadeOutGain);
}

/** Silent outside its span, so crossfading tracks each follow their own envelope (ADR-0023). */
export function trackGainAt(track: PlacedMusicEnvelope, timeMs: number): number {
  return musicGainAt(track, timeMs - track.atMs);
}

/** Where in the track slideshow time `timeMs` plays, in seconds. */
export function trackSecondsAt(track: PlacedMusicEnvelope, timeMs: number): number {
  return (track.startMs + timeMs - track.atMs) / MILLISECONDS_PER_SECOND;
}

/** Whether the track is heard at slideshow time `timeMs`: from its `atMs` until its end. */
export function isTrackHeardAt(track: PlacedMusicEnvelope, timeMs: number): boolean {
  const intoTrackMs = timeMs - track.atMs;
  return intoTrackMs >= 0 && intoTrackMs < track.endMs - track.startMs;
}

/** How long the music takes to rise when the show starts part-way. */
export const START_FADE_IN_MS = 1000;

/** Full before `fromMs`, so a replay from the start is untouched. */
export function startFadeGainAt(fromMs: number, timeMs: number): number {
  if (timeMs < fromMs) {
    return 1;
  }
  return Math.min(1, (timeMs - fromMs) / START_FADE_IN_MS);
}
