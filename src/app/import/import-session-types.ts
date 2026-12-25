import type { ChosenSongMarks } from "../sample-music/chosen-song-marks";
import type { NetworkStatus } from "../../immich/immich-availability";
import type { LibraryStore } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { SlideshowHome } from "../routes/slideshow-storage";
import type { SampleSongPickPorts, SampleSongRow } from "../sample-music/sample-song-pick";
import type { ChosenMusic, MusicPickPorts, PendingSong } from "./music-pick";
import type { PictureIntakePorts } from "./picture-intake";

export const DEVICE_HOME = "device" satisfies SlideshowHome;
export const SERVER_HOME = "server" satisfies SlideshowHome;

/** What `ImportSession` needs from its host: storage, the server and picking music and pictures. */
export interface ImportSessionPorts extends PictureIntakePorts, MusicPickPorts {
  readonly store: LibraryStore;
  /** One audio blob per song, in playlist order. */
  createOnServer(slideshow: StoredSlideshow, songsAudio: readonly Blob[]): Promise<StoredSlideshow>;
  /** Marks a slideshow created with the suggested song as Glissando left it (ADR-0067). */
  readonly chosenSongMarks: Pick<ChosenSongMarks, "add">;
  /** Uniform in [0, 1); what Shuffle draws the pictures step's order from. */
  readonly random: () => number;
  /** `undefined` when the build turns sample music off (SAMPLE_MUSIC.md): no track can be added. */
  readonly sampleMusic?: SampleSongPickPorts;
  /** What the song suggestion asks whether it may download (ADR-0067). */
  readonly network: Pick<NetworkStatus, "isOnline">;
}

/** A song of step 2's list: chosen, or still pending; `key` names its row. */
export type ImportSong =
  | PendingSong
  | ({ readonly key: number } & ChosenMusic)
  | ({ readonly key: number } & SampleSongRow);

export type ChosenSong = Extract<ImportSong, { kind: "chosen" }>;

/** Where the slideshow lives (step 1) and step 2's choices. */
export interface ImportChoices {
  /** A server slideshow links Immich photos and is created on the server (ADR-0018). */
  readonly home: SlideshowHome;
  /** Played one after another in this order (ADR-0023). */
  readonly songs: readonly ImportSong[];
  /** A song is being chosen for this slideshow and has no row yet (ADR-0067). */
  readonly suggesting?: true;
  /** The music repeats from its first song for as long as the slideshow lasts (ADR-0047). */
  readonly repeatMusic?: true;
}

/** The songs the slideshow is created with, in the list's order. */
export function chosenSongs(choices: ImportChoices): ChosenSong[] {
  return choices.songs.filter((song): song is ChosenSong => song.kind === "chosen");
}

export const INITIAL_CHOICES: ImportChoices = {
  home: DEVICE_HOME,
  songs: [],
};
