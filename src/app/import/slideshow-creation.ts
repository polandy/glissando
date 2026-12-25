import { buildStoredSlideshow } from "../../compose";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { SERVER_HOME } from "../../server-library/server-library-memory";
import { DOWNLOADING_SAMPLE } from "../sample-music/sample-song-pick";
import { chosenSongs, type ImportChoices, type ImportSessionPorts } from "./import-session-types";
import { CONVERTING_SONG, READING_SONG } from "./music-pick";
import type { PictureIntake } from "./picture-intake";
import { songRecord, storeChosenSongs } from "./sample-track-intake";
import type { SessionArrangement } from "./session-arrangement";

const PENDING_SONG_KINDS: ReadonlySet<string> = new Set([
  READING_SONG,
  CONVERTING_SONG,
  DOWNLOADING_SAMPLE,
]);

/** What the import has when its slideshow is created. */
export interface CreationSource {
  readonly intake: PictureIntake;
  readonly arrangement: SessionArrangement;
  readonly choices: ImportChoices;
  readonly ports: Pick<ImportSessionPorts, "store" | "newId" | "now">;
}

export interface NewSlideshow {
  readonly slideshow: StoredSlideshow;
  readonly songFiles: readonly Blob[];
  /** Pictures were still being read or checked: the import goes on behind the slideshow. */
  readonly importRunsOn: boolean;
}

/** The record from the pictures stored so far; a device slideshow's songs are stored on the way. */
export async function newSlideshow(
  { intake, arrangement, choices, ports }: CreationSource,
  locale: string,
  title: string | undefined,
): Promise<NewSlideshow> {
  // A link still reading colours is waited for; one that failed is reported already.
  await intake.linked();
  const { pictures, busy } = intake.pictures.state;
  const importRunsOn = busy || intake.culling.state.checking !== null;
  const { order, own } = arrangement.state;
  if (pictures.length === 0) {
    throw new Error("cannot create a slideshow with no pictures: import at least one first");
  }
  if (choices.songs.some(({ kind }) => PENDING_SONG_KINDS.has(kind))) {
    throw new Error(
      "cannot create the slideshow: a song is still being read, converted or downloaded",
    );
  }
  const chosen = chosenSongs(choices);
  const songs =
    choices.home === SERVER_HOME
      ? chosen.map((song) => songRecord(ports.newId(), song))
      : await storeChosenSongs(chosen, {
          putMusic: (id, audio) => ports.store.putMusic(id, audio),
          claim: (id) => intake.claim(id),
          newId: () => ports.newId(),
        });
  const slideshow = buildStoredSlideshow({
    id: ports.newId(),
    createdAt: ports.now().toISOString(),
    pictures,
    order,
    songs,
    ...(own ? { ownOrder: true } : {}),
    ...(choices.repeatMusic ? { repeatMusic: true } : {}),
    locale,
    ...(title === undefined ? {} : { title }),
  });
  return { slideshow, songFiles: chosen.map(({ file }) => file), importRunsOn };
}
