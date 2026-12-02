/** Pure BS.1770-4 loudness and song levelling (docs/dev/library/MUSIC.md); no DOM, no Web Audio. */
export {
  ABSOLUTE_GATE_LUFS,
  excerptLoudnessLufs,
  lufsOf,
  meanSquaresInside,
} from "./excerpt-loudness";
export { excerptPeakDbfs } from "./excerpt-peak";
export {
  decibelsToGain,
  levelSong,
  MUSIC_PEAK_CEILING_DBFS,
  MUSIC_TARGET_LOUDNESS_LUFS,
  type SongLevel,
  type SongLevelInput,
} from "./level-song";
export { loudestStretchStartMs } from "./loudest-stretch";
export {
  LOUDNESS_BLOCK_MS,
  LOUDNESS_HOP_MS,
  measureLoudness,
  type MusicLoudness,
} from "./measure-loudness";
export { musicLoudnessToJson, parseMusicLoudness } from "./music-loudness-json";
