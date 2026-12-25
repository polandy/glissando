import { buildStoredSlideshow } from "../../compose";
import type { ImmichPhoto } from "../../immich/immich-client";
import type { PictureImport, SkippedFile } from "../../import/picture-import";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { SampleTrack, SampleTrackId } from "../../sample-music/sample-tracks";
import type { SlideshowHome } from "../routes/slideshow-storage";
import { addPickedSongs, type SongReadQueue } from "./picked-song-intake";
import type { SetAsideGroup } from "./picture-culling";
import { PictureIntake } from "./picture-intake";
import {
  addSampleTrack as addSampleTrackRow,
  isSampleTrackAdded as isSampleTrackAddedRow,
  removeSampleTrack as removeSampleTrackRow,
  songRecord,
  storeChosenSongs,
} from "./sample-track-intake";
import { SessionArrangement } from "./session-arrangement";
import type { SongRowHost } from "./song-row-host";
import { SongSuggestion } from "./song-suggestion";
import {
  chosenSongs,
  INITIAL_CHOICES,
  type ImportChoices,
  type ImportSessionPorts,
} from "./import-session-types";

export type {
  ChosenSong,
  ImportChoices,
  ImportSessionPorts,
  ImportSong,
} from "./import-session-types";
export { chosenSongs } from "./import-session-types";

/** Lives as long as the tab keeps it, so a back gesture keeps the selection. */
export class ImportSession {
  readonly intake: PictureIntake;
  readonly pictures: PictureImport;
  /** The pictures step's strip order for this new slideshow (IMPORT_ARRANGING.md, Order). */
  readonly arrangement: SessionArrangement;
  readonly #ports: ImportSessionPorts;
  readonly #choiceListeners = new Set<(choices: ImportChoices) => void>();
  #choices = INITIAL_CHOICES;
  readonly #suggestion: SongSuggestion;
  #nextSongKey = 0;
  /** Per song in the list, by key: cancels its reading when it is removed. */
  readonly #songReads = new Map<number, AbortController>();
  /** Songs are read one at a time, in the order picked: a conversion takes the device's power. */
  #songQueue: Promise<void> = Promise.resolve();
  readonly #songRowHost: SongRowHost = {
    songs: () => this.#choices.songs,
    setSongs: (songs) => this.#setChoices({ songs }),
    nextKey: () => (this.#nextSongKey += 1),
    beginRead: (key) => {
      const controller = new AbortController();
      this.#songReads.set(key, controller);
      return controller.signal;
    },
    endRead: (key) => void this.#songReads.delete(key),
    readSignal: (key) => this.#songReads.get(key)?.signal,
    removeSong: (key) => this.removeSong(key),
  };
  readonly #songReadQueue: SongReadQueue = {
    next: (step) => {
      const read = this.#songQueue.then(step);
      // The next read waits for this one's end; its failure is the caller's, through `next`.
      this.#songQueue = read.catch(() => undefined);
      return read;
    },
  };

  /** The chosen files the import left out. */
  get skipped(): readonly SkippedFile[] {
    return this.pictures.state.skipped;
  }

  /** The pictures the slideshow is created without. */
  get setAside(): readonly SetAsideGroup[] {
    return this.intake.culling.state.groups;
  }

  constructor(ports: ImportSessionPorts) {
    this.#ports = ports;
    this.intake = new PictureIntake(ports);
    this.pictures = this.intake.pictures;
    this.arrangement = new SessionArrangement({
      pictures: this.pictures,
      exempt: (ids) => this.intake.culling.exempt(ids),
      random: ports.random,
    });
    this.#suggestion = new SongSuggestion(
      {
        ...this.#songRowHost,
        setSuggesting: (suggesting) => this.#setSuggesting(suggesting),
      },
      ports,
    );
  }

  /** The Svelte store contract over step 2's choices. */
  readonly choices = {
    current: (): ImportChoices => this.#choices,
    subscribe: (listener: (choices: ImportChoices) => void): (() => void) => {
      this.#choiceListeners.add(listener);
      listener(this.#choices);
      return () => this.#choiceListeners.delete(listener);
    },
  };

  /** Where the slideshow lives; fixed once a picture is in. */
  chooseHome(home: SlideshowHome): void {
    if (home === this.#choices.home) return;
    if (
      this.pictures.state.pictures.length > 0 ||
      this.pictures.state.busy ||
      this.intake.linking.current()
    ) {
      throw new Error(`cannot move the slideshow to the ${home}: clear the pictures first`);
    }
    this.#setChoices({ home });
  }

  addPictures(files: readonly File[]): void {
    if (this.#choices.home === "server") {
      throw new Error("a server slideshow only links photos from Immich: add none from the device");
    }
    this.intake.addPictures(files);
  }

  /** Downloaded for a device slideshow, linked for a server slideshow. */
  addImmichPhotos(photos: readonly ImmichPhoto[]): void {
    if (this.#choices.home === "server") {
      this.intake.linkImmichPhotos(photos).catch((error: unknown) => this.#ports.onError(error));
    } else {
      this.intake.addImmichPhotos(photos);
    }
  }

  /** Resolves once an unexpected picture-import error, if any, has been reported or logged. */
  reported(): Promise<void> {
    return this.intake.reported();
  }

  /** Suggests a song the first time the music step opens without one (ADR-0067). */
  openMusicStep(): Promise<void> {
    return this.#suggestion.open();
  }

  /** Appends the files to the song list, each read in turn (picked-song-intake.ts, ADR-0020). */
  addSongs(files: readonly File[]): Promise<void> {
    this.#suggestion.withdraw();
    return addPickedSongs(this.#songRowHost, files, this.#ports, this.#songReadQueue);
  }

  /** Takes the song out of the list, cancelling its conversion. */
  removeSong(key: number): void {
    this.#suggestion.touch();
    this.#songReads.get(key)?.abort();
    this.#songReads.delete(key);
    this.#setChoices({ songs: this.#choices.songs.filter((song) => song.key !== key) });
  }

  /** Whether `trackId` already has a row: downloading or chosen (SAMPLE_MUSIC.md). */
  isSampleTrackAdded(trackId: SampleTrackId): boolean {
    return isSampleTrackAddedRow(this.#songRowHost, trackId);
  }

  /** Reuses a track already on the device, else downloads it; a listed track is left alone. */
  addSampleTrack(track: SampleTrack): Promise<void> {
    this.#suggestion.withdraw();
    return addSampleTrackRow(this.#songRowHost, track, this.#ports.sampleMusic);
  }

  /** Takes the row holding `trackId` out of the list, cancelling its download. */
  removeSampleTrack(trackId: SampleTrackId): void {
    removeSampleTrackRow(this.#songRowHost, trackId);
  }

  /** A pending song keeps its place among the others. */
  moveSong(key: number, toIndex: number): void {
    this.#suggestion.touch();
    const songs = this.#choices.songs;
    const song = songs.find((candidate) => candidate.key === key);
    const target = chosenSongs(this.#choices)[toIndex];
    if (song === undefined || target === undefined) {
      throw new Error(
        `cannot move song ${String(key)} to place ${String(toIndex)}: no such song or place`,
      );
    }
    // Inserted where the target stood: before it moving up, after it moving down.
    const at = songs.indexOf(target);
    const others = songs.filter((candidate) => candidate !== song);
    this.#setChoices({ songs: [...others.slice(0, at), song, ...others.slice(at)] });
  }

  /** `undefined`: the music plays once through, as it does by default (ADR-0047). */
  setRepeatMusic(repeatMusic: true | undefined): void {
    this.#suggestion.repeatChosen();
    // `repeatMusic` is absent, not `undefined`, when turned off: it is an optional property.
    const { repeatMusic: previous, ...rest } = this.#choices;
    void previous;
    this.#publish(repeatMusic === undefined ? rest : { ...rest, repeatMusic });
  }

  /** Writes the slideshow record last, so a failure keeps the session as it was. */
  async create(locale: string, title?: string): Promise<StoredSlideshow> {
    // A link still reading colours is waited for; one that failed is reported already.
    await this.intake.linked();
    const state = this.pictures.state;
    if (state.busy) {
      throw new Error("cannot create the slideshow: pictures are still being imported");
    }
    if (this.intake.culling.state.checking !== null) {
      throw new Error("cannot create the slideshow: pictures are still being checked");
    }
    if (state.pictures.length === 0) {
      throw new Error("cannot create a slideshow with no pictures: import at least one first");
    }
    if (
      this.#choices.songs.some(
        (song) =>
          song.kind === "reading" ||
          song.kind === "converting" ||
          song.kind === "downloadingSample",
      )
    ) {
      throw new Error(
        "cannot create the slideshow: a song is still being read, converted or downloaded",
      );
    }
    const onServer = this.#choices.home === "server";
    const chosenForYou = this.#suggestion.untouched(this.#choices);
    const chosen = chosenSongs(this.#choices);
    const songs = onServer
      ? chosen.map((song) => songRecord(this.#ports.newId(), song))
      : await storeChosenSongs(chosen, {
          putMusic: (id, audio) => this.#ports.store.putMusic(id, audio),
          claim: (id) => this.intake.claim(id),
          newId: () => this.#ports.newId(),
        });
    const slideshow = buildStoredSlideshow({
      id: this.#ports.newId(),
      createdAt: this.#ports.now().toISOString(),
      pictures: state.pictures,
      order: this.arrangement.state.order,
      songs,
      ...(this.arrangement.state.own ? { ownOrder: true } : {}),
      ...(this.#choices.repeatMusic ? { repeatMusic: true } : {}),
      locale,
      ...(title === undefined ? {} : { title }),
    });
    if (onServer) {
      const files = chosen.map((song) => song.file);
      return this.#marked(await this.#ports.createOnServer(slideshow, files), chosenForYou);
    }
    await this.#ports.store.saveSlideshow(slideshow);
    await this.intake.endClaim();
    return this.#marked(slideshow, chosenForYou);
  }

  #marked(created: StoredSlideshow, chosenForYou: boolean): StoredSlideshow {
    if (chosenForYou) this.#ports.chosenSongMarks.add(created.id);
    return created;
  }

  /** Resolves once the store no longer spares the discarded media. */
  discard(): Promise<void> {
    for (const read of this.#songReads.values()) read.abort();
    this.#songReads.clear();
    this.#suggestion.reset();
    this.#setChoices(INITIAL_CHOICES);
    this.arrangement.reset();
    return this.intake.discard();
  }

  #setChoices(change: Partial<ImportChoices>): void {
    this.#publish({ ...this.#choices, ...change });
  }

  #setSuggesting(suggesting: boolean): void {
    const { suggesting: previous, ...rest } = this.#choices;
    void previous;
    this.#publish(suggesting ? { ...rest, suggesting } : rest);
  }

  #publish(choices: ImportChoices): void {
    this.#choices = this.#suggestion.withRepeat(choices);
    for (const listener of this.#choiceListeners) {
      listener(this.#choices);
    }
  }
}
