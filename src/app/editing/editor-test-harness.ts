/** Shared set-up of the `SlideshowEditor` tests. */
import { createTranslator } from "../i18n/translator";
import { moodName } from "../screens/slideshow/mood-text";
import { createMemoryStorage } from "../testing/memory-storage";
import { createStorageChosenSongMarks } from "../sample-music/chosen-song-marks";
import { MediaNotFoundError } from "../../library/library-store";
import type { StoredMusic, StoredSlideshow } from "../../library/stored-slideshow";
import type { PictureFocus } from "../../library/picture-focus";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { Toaster } from "../toast/toaster";
import type { EditRefusal } from "./edit-refusal";
import { SlideshowEditor } from "./slideshow-editor";

/** A square picture's size; a test that needs portrait pairs (ADR-0028) passes `PORTRAIT_SIZE`. */
const SQUARE_SIZE = { width: 100, height: 100 };

/** A portrait picture's size, so consecutive pictures pair up (ADR-0028). */
export const PORTRAIT_SIZE = { width: 300, height: 400 };

export function stored(ids: readonly string[], size = SQUARE_SIZE): StoredSlideshow {
  return {
    id: "show",
    title: "Juli 2025",
    createdAt: "2025-07-02T00:00:00Z",
    pictures: ids.map((id) => ({
      id,
      capturedAt: "2025-07-01T10:00:00Z",
      ...size,
      fileName: `${id}.jpg`,
      colours: { veil: "#404040", accent: "#C0C0C0" },
    })),
    secondsPerPicture: 5,
    songs: [],
  };
}

const EDITED_AT = new Date("2026-10-08T12:00:00Z");

/** A memory store that records the editing calls, in the order they were made. */
class RecordingStore extends MemoryLibraryStore {
  readonly calls: string[] = [];
  /** The next updates fail with these, as a server can refuse an edit. */
  readonly refusals: Error[] = [];

  override claimMedia(claimId: string, startedAt: Date, mediaId: string): Promise<void> {
    this.calls.push(`claim ${mediaId}`);
    return super.claimMedia(claimId, startedAt, mediaId);
  }

  override releaseClaim(claimId: string): Promise<void> {
    this.calls.push("release");
    return super.releaseClaim(claimId);
  }

  override updateSlideshow(slideshow: StoredSlideshow): Promise<void> {
    this.calls.push(`update ${slideshow.pictures.map((picture) => picture.id).join("")}`);
    const refusal = this.refusals.shift();
    if (refusal !== undefined) return Promise.reject(refusal);
    return super.updateSlideshow(slideshow);
  }
}

const { t } = createTranslator("de");

/** An editor over a stored slideshow whose pictures' media is stored too. */
export async function setUp(
  ids: readonly string[] = ["a", "b", "c", "d"],
  music: StoredMusic | readonly StoredMusic[] | null = null,
  size = SQUARE_SIZE,
) {
  const scheduler = new FakeScheduler();
  const toaster = new Toaster(scheduler);
  const store = new RecordingStore();
  const errors: unknown[] = [];
  let gone = 0;
  const refused: EditRefusal[] = [];
  const songs = music === null ? [] : "id" in music ? [music] : music;
  const initial = { ...stored(ids, size), songs };
  for (const song of songs) {
    await store.putMusic(song.id, new Blob([song.id]));
  }
  for (const id of ids) {
    await store.putPicture(id, { display: new Blob([id]), thumbnail: new Blob([id]) });
  }
  await store.saveSlideshow(initial);
  let claims = 0;
  /** The pictures' focus as known to the screen; a test sets what the pass found. */
  const focus = new Map<string, PictureFocus>();
  const chosenSongMarks = createStorageChosenSongMarks(createMemoryStorage(), () => {});
  const editor = new SlideshowEditor(initial, {
    store,
    focusOf: (pictureId) => focus.get(pictureId),
    toaster,
    newId: () => `claim-${(claims += 1)}`,
    now: () => EDITED_AT,
    onError: (error) => errors.push(error),
    onGone: () => (gone += 1),
    onRefused: (reason) => refused.push(reason),
    removedText: (count) => (count === 1 ? "Bild entfernt" : `${count} Bilder entfernt`),
    addedText: (count) => `${count} Bilder hinzugefügt`,
    undoLabel: () => "Rückgängig",
    lastPictureText: () => "Das letzte Bild bleibt.",
    everyPictureText: () => "Mindestens ein Bild bleibt.",
    motionAutomaticText: () => "Bewegung wieder automatisch",
    timingAutomaticText: () => "Zeitablauf wieder automatisch",
    captionClearedText: () => "Bildtitel entfernt",
    slideshowTransitionResetText: () => "Übergänge wieder auf Überblenden",
    openingCardRemovedText: () => "Titelbild entfernt",
    closingCardRemovedText: () => "Schlussbild entfernt",
    chapterDeletedText: () => "Kapitel gelöscht",
    chapterTitleResetText: () => "Kapiteltitel wieder automatisch",
    chapterSubtitleResetText: () => "Kapitel-Untertitel wieder automatisch",
    clipResetText: () => "Clip zurückgesetzt",
    portraitPicturesResetText: () => "Hochformatbilder wieder automatisch",
    lookResetText: () => "Look entfernt",
    moodResetText: () => "Stimmung ausgeschaltet",
    moodNowCustomText: () => "Keine Stimmung ist an",
    moodLeftKeepsRestText: (mood) => t("mood.leftKeepsRest", { mood: moodName(t, mood) }),
    moodStyleResetText: () => t("mood.ownResetDone"),
    moodRepeatOnText: () => t("mood.repeatOn"),
    songRemovedText: () => "Song entfernt",
    shuffledText: (count) => `${count} Bilder gemischt`,
    sortedByDateText: (count) => `${count} Bilder nach Datum sortiert`,
    pairSplitText: (first, second) => `Bilder ${first} und ${second} getrennt`,
    pairRejoinedText: (first, second) => `Bilder ${first} und ${second} wieder als Paar`,
    pairRejoinedSplitText: ([first, second], [splitFirst, splitSecond], chain) =>
      `Bilder ${first} und ${second} wieder als Paar, ${splitFirst} und ${splitSecond} getrennt${chain ? " …" : ""}`,
    random: () => 0,
    chosenSongMarks,
    automaticTitle: () => "Juli 2025",
    locale: () => "de-DE",
  });
  const order = () => editor.slideshow.pictures.map((picture) => picture.id);
  const storedOrder = async () => {
    await editor.settled();
    return (await store.getSlideshow("show")).pictures.map((picture) => picture.id);
  };
  const storedTitle = async () => {
    await editor.settled();
    return (await store.getSlideshow("show")).title;
  };
  /** Whether a clean-up, as any tab runs it, leaves the picture's media in place. */
  const mediaSurvivesCleanUp = async (id: string) => {
    await editor.settled();
    await store.deleteUnreferencedMedia(EDITED_AT);
    try {
      await store.pictureBlob(id);
      return true;
    } catch (error) {
      if (error instanceof MediaNotFoundError) {
        return false;
      }
      throw error;
    }
  };
  /** Whether a clean-up, as any tab runs it, leaves the music's media in place. */
  const musicSurvivesCleanUp = async (id: string) => {
    await editor.settled();
    await store.deleteUnreferencedMedia(EDITED_AT);
    try {
      await store.musicBlob(id);
      return true;
    } catch (error) {
      if (error instanceof MediaNotFoundError) {
        return false;
      }
      throw error;
    }
  };
  const goneCount = () => gone;
  const storedMusic = async () => {
    await editor.settled();
    return (await store.getSlideshow("show")).songs[0];
  };
  const storedPicture = async (id: string) => {
    await editor.settled();
    return (await store.getSlideshow("show")).pictures.find((picture) => picture.id === id);
  };
  return {
    focus,
    scheduler,
    toaster,
    store,
    editor,
    chosenSongMarks,
    errors,
    order,
    storedOrder,
    storedTitle,
    storedMusic,
    storedPicture,
    mediaSurvivesCleanUp,
    musicSurvivesCleanUp,
    goneCount,
    refused,
  };
}
