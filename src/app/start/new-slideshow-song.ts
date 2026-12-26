import type { NetworkStatus } from "../../immich/immich-availability";
import { SlideshowNotFoundError, type LibraryStore } from "../../library/library-store";
import { addSongs, setRepeatMusic } from "../../library/slideshow-edits-songs";
import type { StoredMusic } from "../../library/stored-slideshow";
import { sampleMediaId } from "../../sample-music/sample-tracks";
import { DEVICE_HOME } from "../import/import-session-types";
import type { SlideshowEdit } from "../import/running-import";
import type { SlideshowHome } from "../routes/slideshow-storage";
import type { SongStorage } from "../music-editor/song-intake";
import type { ChosenSongMarks } from "../sample-music/chosen-song-marks";
import {
  PICK_ABORTED,
  PICK_FAILED,
  pickSampleTrack,
  type SampleSongPickPorts,
} from "../sample-music/sample-song-pick";
import { pickSuggestedTrack } from "../sample-music/suggested-track";

/** Where a new slideshow lives, as its song is stored and added there. */
interface SongHome {
  readonly store: Pick<LibraryStore, "listSlideshows" | "updateSlideshowWith">;
  readonly storage: Pick<SongStorage, "storeSample">;
  /** A song was added: its beats and loudness are to be found. */
  added(): void;
}

export interface NewSlideshowSongPorts extends SongHome {
  /** `undefined` when the build turns sample music off: no song is chosen. */
  readonly sampleMusic?: SampleSongPickPorts;
  readonly network: Pick<NetworkStatus, "isOnline">;
  /** A removed mark says the user touched that slideshow's music. */
  readonly marks: Pick<ChosenSongMarks, "add" | "remove" | "onRemove">;
  /** The Glissando server, for a slideshow that lives there. */
  readonly server: SongHome;
  log(error: unknown): void;
}

/** The song a slideshow made by "New slideshow" gets unasked (ADR-0067); never rejects. */
export class NewSlideshowSongs {
  readonly #ports: NewSlideshowSongPorts;
  readonly #coming = new Map<string, AbortController>();
  /** The edit being stored, for a screen that opens meanwhile. */
  readonly #storing = new Map<string, SlideshowEdit>();
  readonly #listeners = new Set<() => void>();
  readonly #followers = new Map<string, Set<(edit: SlideshowEdit) => void>>();

  constructor(ports: NewSlideshowSongPorts) {
    this.#ports = ports;
    ports.marks.onRemove((slideshowId) => this.#drop(slideshowId));
  }

  isComing(slideshowId: string): boolean {
    return this.#coming.has(slideshowId);
  }

  /** Called at once and with every change; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    listener();
    return () => this.#listeners.delete(listener);
  }

  /** Tells the edit that adds the song, so an open screen keeps it; returns the unsubscribe function. */
  follow(slideshowId: string, listener: (edit: SlideshowEdit) => void): () => void {
    const followers = this.#followers.get(slideshowId) ?? new Set();
    this.#followers.set(slideshowId, followers.add(listener));
    const storing = this.#storing.get(slideshowId);
    if (storing !== undefined) listener(storing);
    return () => {
      followers.delete(listener);
      if (followers.size === 0) this.#followers.delete(slideshowId);
    };
  }

  async choose(slideshowId: string, home: SlideshowHome = DEVICE_HOME): Promise<void> {
    const { sampleMusic } = this.#ports;
    if (sampleMusic === undefined) return;
    const songHome = home === DEVICE_HOME ? this.#ports : this.#ports.server;
    const current = new AbortController();
    this.#coming.set(slideshowId, current);
    this.#publish();
    try {
      await this.#fetch(slideshowId, songHome, sampleMusic, current.signal);
    } catch (error) {
      this.#ports.log(error);
    } finally {
      if (this.#coming.get(slideshowId) === current) this.#drop(slideshowId);
    }
  }

  async #fetch(
    slideshowId: string,
    home: SongHome,
    sampleMusic: SampleSongPickPorts,
    signal: AbortSignal,
  ): Promise<void> {
    const track = await pickSuggestedTrack(
      { store: home.store, network: this.#ports.network },
      sampleMusic,
    );
    if (track === undefined || signal.aborted) return;
    const result = await pickSampleTrack(track, sampleMusic, () => {}, signal);
    if (signal.aborted || result.kind === PICK_ABORTED) return;
    if (result.kind === PICK_FAILED) {
      this.#ports.log(result.cause);
      return;
    }
    // Written even when the device holds it: a clean-up may have run before the claim.
    const audio = await home.storage.storeSample(result.file, sampleMediaId(track.id), false);
    try {
      if (signal.aborted) return;
      await this.#add(slideshowId, home, {
        id: audio.id,
        fileName: result.file.name,
        durationMs: track.durationMs,
        mimeType: result.file.type,
        sampleTrack: track.id,
      });
    } finally {
      await audio.release();
    }
  }

  async #add(slideshowId: string, home: SongHome, song: StoredMusic): Promise<void> {
    const { marks } = this.#ports;
    const { store } = home;
    const edit: SlideshowEdit = (slideshow) =>
      slideshow.songs.length > 0 ? slideshow : setRepeatMusic(addSongs(slideshow, [song]), true);
    // Before the edit is shown: the screen reads the mark as it redraws.
    marks.add(slideshowId);
    this.#storing.set(slideshowId, edit);
    try {
      const stored = store.updateSlideshowWith(slideshowId, edit);
      for (const listener of this.#followers.get(slideshowId) ?? []) listener(edit);
      // Another window may have given it music.
      if (!(await stored).songs.some(({ id }) => id === song.id)) marks.remove(slideshowId);
      else home.added();
    } catch (error) {
      marks.remove(slideshowId);
      if (!(error instanceof SlideshowNotFoundError)) throw error;
    } finally {
      this.#storing.delete(slideshowId);
    }
  }

  #drop(slideshowId: string): void {
    const coming = this.#coming.get(slideshowId);
    if (coming === undefined) return;
    this.#coming.delete(slideshowId);
    coming.abort();
    this.#publish();
  }

  #publish(): void {
    for (const listener of this.#listeners) listener();
  }
}
