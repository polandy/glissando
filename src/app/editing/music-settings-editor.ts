import type { BetweenSongs, MusicTrim, PictureChanges } from "../../library/own-music";
import type { PictureLength } from "../../library/picture-length";
import {
  addSongs,
  moveSong,
  removeSong,
  setBetweenSongs,
  setRepeatMusic,
  songIndex,
} from "../../library/slideshow-edits-songs";
import {
  setMusicFadeIn,
  setMusicFadeOut,
  setMusicPictureChanges,
  setMusicTrim,
  setMusicVolume,
} from "../../library/slideshow-edits-music";
import { setPictureLength, setSecondsPerPicture } from "../../library/slideshow-edits-timing";
import type { StoredMusic, StoredSlideshow } from "../../library/stored-slideshow";
import type { ChosenSongMarks } from "../sample-music/chosen-song-marks";
import { offerMoodLeftUndo } from "./mood-left-undo";
import { REPEAT_MUSIC_SETTING, type ResetUndo } from "./reset-undo";
import type { SongRemovalUndo } from "./song-removal-undo";

/** What `MusicSettingsEditor` needs from the screen to word its undo toast. */
export interface MusicSettingsPorts {
  /** The undo toast's text after this edit silently left an active mood (ADR-0045 `leaveMood`). */
  readonly moodNowCustomText: () => string;
  readonly chosenSongMarks: Pick<ChosenSongMarks, "remove">;
  readonly moodRepeatOnText: () => string;
}

/** Playlist and timing edits; only a song's removal and leaving a mood offer an undo. */
export class MusicSettingsEditor {
  readonly #songRemoval: SongRemovalUndo;
  readonly #ports: MusicSettingsPorts;
  readonly #reset: ResetUndo;
  readonly #current: () => StoredSlideshow;
  readonly #apply: (slideshow: StoredSlideshow) => void;

  constructor(
    songRemoval: SongRemovalUndo,
    ports: MusicSettingsPorts,
    reset: ResetUndo,
    current: () => StoredSlideshow,
    apply: (slideshow: StoredSlideshow) => void,
  ) {
    this.#songRemoval = songRemoval;
    this.#ports = ports;
    this.#reset = reset;
    this.#current = current;
    this.#apply = apply;
  }

  /** A music edit is the user's own choice: the suggested song's mark goes, before any redraw. */
  #applyMusic(slideshow: StoredSlideshow): void {
    this.#ports.chosenSongMarks.remove(slideshow.id);
    this.#apply(slideshow);
  }

  /** Appends `songs`, their media already stored, to the playlist (ADR-0023). */
  addSongs(songs: readonly StoredMusic[]): void {
    this.#applyMusic(addSongs(this.#current(), songs));
  }

  /** The song's media stays claimed while its toast is shown, so no clean-up deletes it. */
  removeSong(songId: string): void {
    const slideshow = this.#current();
    const index = songIndex(slideshow, songId);
    const song = slideshow.songs[index] as StoredMusic;
    this.#songRemoval.add(song, index, (removed, at) => {
      const restored = addSongs(this.#current(), [removed]);
      this.#applyMusic(moveSong(restored, removed.id, Math.min(at, restored.songs.length - 1)));
    });
    this.#applyMusic(removeSong(slideshow, songId));
  }

  /** Moves the song to `toIndex` of the playlist. */
  moveSong(songId: string, toIndex: number): void {
    this.#applyMusic(moveSong(this.#current(), songId, toIndex));
  }

  /** `"sequence"`: one song after another; `undefined`: they crossfade. */
  setBetweenSongs(betweenSongs: BetweenSongs | undefined): void {
    this.#applyMusic(setBetweenSongs(this.#current(), betweenSongs));
  }

  /** `true` repeats the playlist instead of shrinking pictures to fit it (ADR-0047). */
  setRepeatMusic(repeatMusic: true | undefined): void {
    this.#reset.supersede(this.#current().id, REPEAT_MUSIC_SETTING);
    this.#applyMusic(setRepeatMusic(this.#current(), repeatMusic));
  }

  /** Repeats the playlist until the slideshow ends, with an undo (the Mood sheet's notice). */
  repeatMusicToTheEnd(): void {
    const before = this.#current();
    if (before.repeatMusic === true) {
      return;
    }
    this.#applyMusic(setRepeatMusic(before, true));
    this.#reset.offer(before.id, REPEAT_MUSIC_SETTING, this.#ports.moodRepeatOnText(), () =>
      this.#applyMusic(setRepeatMusic(this.#current(), undefined)),
    );
  }

  /** Plays only `trim` of the song; `undefined` or the whole track plays all of it. */
  setMusicTrim(songId: string, trim: MusicTrim | undefined): void {
    this.#applyMusic(setMusicTrim(this.#current(), songId, trim));
  }

  /** The song's own fade-in in ms, 0 being off; `undefined` makes it automatic. */
  setMusicFadeIn(songId: string, fadeInMs: number | undefined): void {
    this.#applyMusic(setMusicFadeIn(this.#current(), songId, fadeInMs));
  }

  /** The song's own fade-out in ms, 0 being off; `undefined` makes it automatic. */
  setMusicFadeOut(songId: string, fadeOutMs: number | undefined): void {
    this.#applyMusic(setMusicFadeOut(this.#current(), songId, fadeOutMs));
  }

  /** `"even"` shares the song evenly; `undefined` changes the pictures on the beat (ADR-0021). */
  setMusicPictureChanges(songId: string, pictureChanges: PictureChanges | undefined): void {
    this.#applyMusic(setMusicPictureChanges(this.#current(), songId, pictureChanges));
  }

  /** The song's own volume in whole dB off the levelled default; `undefined` or `0` levels it. */
  setMusicVolume(songId: string, volumeDb: number | undefined): void {
    this.#applyMusic(setMusicVolume(this.#current(), songId, volumeDb));
  }

  /** `"seconds"` keeps the seconds with music, `undefined` fills it; leaves a mood (ADR-0045). */
  setPictureLength(pictureLength: PictureLength | undefined): void {
    const before = this.#current();
    this.#apply(setPictureLength(before, pictureLength));
    offerMoodLeftUndo(
      this.#reset,
      before,
      this.#current,
      this.#ports.moodNowCustomText,
      this.#apply,
    );
  }

  /** In half-second steps; leaves an active mood first, which the toast undoes (ADR-0045). */
  setSecondsPerPicture(seconds: number): void {
    const before = this.#current();
    this.#apply(setSecondsPerPicture(before, seconds));
    offerMoodLeftUndo(
      this.#reset,
      before,
      this.#current,
      this.#ports.moodNowCustomText,
      this.#apply,
    );
  }
}
