import type { NetworkStatus } from "../../immich/immich-availability";
import type { LibraryStore } from "../../library/library-store";
import {
  DOWNLOADING_SAMPLE,
  sampleTrackRow,
  type SampleSongPickPorts,
} from "../sample-music/sample-song-pick";
import { pickSuggestedTrack } from "../sample-music/suggested-track";
import { chosenSongs, type ImportChoices } from "./import-session-types";
import { addSampleTrack } from "./sample-track-intake";
import type { SongRowHost } from "./song-row-host";

export interface SongSuggestionPorts {
  readonly store: Pick<LibraryStore, "listSlideshows">;
  /** `undefined` when the build turns sample music off: nothing is suggested. */
  readonly sampleMusic?: SampleSongPickPorts;
  readonly network: Pick<NetworkStatus, "isOnline">;
  log(error: unknown): void;
}

export interface SongSuggestionHost extends SongRowHost {
  /** Whether a song is being chosen that has no row yet. */
  setSuggesting(suggesting: boolean): void;
}

/** The song a new slideshow gets unasked, once per import session (ADR-0067). */
export class SongSuggestion {
  readonly #host: SongSuggestionHost;
  readonly #ports: SongSuggestionPorts;
  #asked = false;
  #current: AbortController | undefined;
  #rowKey: number | undefined;
  #repeatSetByUser = false;
  #touched = false;

  constructor(host: SongSuggestionHost, ports: SongSuggestionPorts) {
    this.#host = host;
    this.#ports = ports;
  }

  async open(): Promise<void> {
    const sampleMusic = this.#ports.sampleMusic;
    if (this.#asked) return;
    this.#asked = true;
    if (sampleMusic === undefined || this.#host.songs().length > 0) return;
    const current = new AbortController();
    this.#current = current;
    this.#host.setSuggesting(true);
    try {
      const track = await pickSuggestedTrack(this.#ports, sampleMusic);
      // Withdrawn while the library was being read.
      if (current.signal.aborted || track === undefined) return;
      const added = addSampleTrack(this.#host, track, sampleMusic, true);
      this.#rowKey = sampleTrackRow(this.#host.songs(), track.id)?.key;
      this.#host.setSuggesting(false);
      // An unasked song that cannot be had is no error to the user.
      await added.catch((error: unknown) => this.#ports.log(error));
    } finally {
      if (!current.signal.aborted) this.#host.setSuggesting(false);
    }
  }

  /** The user chose music of their own: a suggestion still on its way is dropped. */
  withdraw(): void {
    this.touch();
    if (this.#current === undefined) return;
    this.#current.abort();
    this.#current = undefined;
    this.#host.setSuggesting(false);
    const pending = this.#host
      .songs()
      .find((song) => song.key === this.#rowKey && song.kind === DOWNLOADING_SAMPLE);
    if (pending !== undefined) this.#host.removeSong(pending.key);
  }

  /** The selection was thrown away: the next music step starts over. */
  reset(): void {
    this.withdraw();
    this.#asked = false;
    this.#rowKey = undefined;
    this.#repeatSetByUser = false;
    this.#touched = false;
  }

  /** The user changed the music in the step. */
  touch(): void {
    this.#touched = true;
  }

  repeatChosen(): void {
    this.#repeatSetByUser = true;
    this.touch();
  }

  /** Until the user sets the switch, the music repeats while the suggestion is the only song. */
  withRepeat(choices: ImportChoices): ImportChoices {
    if (this.#repeatSetByUser) return choices;
    const { repeatMusic: previous, ...rest } = choices;
    void previous;
    return this.#alone(choices) ? { ...rest, repeatMusic: true } : rest;
  }

  /** Whether the suggestion is the whole music, as Glissando left it. */
  untouched(choices: ImportChoices): boolean {
    return !this.#touched && this.#alone(choices);
  }

  #alone(choices: ImportChoices): boolean {
    return (
      choices.songs.length === 1 && chosenSongs(choices).some((song) => song.key === this.#rowKey)
    );
  }
}
