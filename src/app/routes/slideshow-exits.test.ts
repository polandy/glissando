import { describe, expect, it } from "vitest";
import { SlideshowNotFoundError } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { SlideshowEditor } from "../editing/slideshow-editor";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { Toaster, type ToastMessage } from "../toast/toaster";
import { deleteShownSlideshow, leaveWithToast } from "./slideshow-exits";
import { createStorageChosenSongMarks } from "../sample-music/chosen-song-marks";
import { createMemoryStorage } from "../testing/memory-storage";

const SHOW: StoredSlideshow = {
  id: "show",
  title: "Juli 2025",
  createdAt: "2025-07-02T00:00:00Z",
  pictures: ["a", "b"].map((id) => ({
    id,
    capturedAt: "2025-07-01T10:00:00Z",
    width: 100,
    height: 100,
    fileName: `${id}.jpg`,
    colours: { veil: "#404040", accent: "#C0C0C0" },
  })),
  songs: [],
  secondsPerPicture: 5,
};

/** Notes which toast was shown when the deletion started. */
class DeletionWatchingStore extends MemoryLibraryStore {
  readonly #toaster: Toaster;
  toastAtDeletion: ToastMessage | null | undefined = undefined;

  constructor(toaster: Toaster) {
    super();
    this.#toaster = toaster;
  }

  override deleteSlideshow(id: string): Promise<void> {
    this.toastAtDeletion = this.#toaster.current;
    return super.deleteSlideshow(id);
  }
}

function editorOver(store: MemoryLibraryStore, toaster: Toaster): SlideshowEditor {
  return new SlideshowEditor(SHOW, {
    store,
    toaster,
    newId: () => "claim-1",
    now: () => new Date("2026-10-08T12:00:00Z"),
    onError: (error) => {
      throw error;
    },
    onGone: () => {},
    onRefused: () => {},
    removedText: () => "Bild entfernt",
    addedText: () => "Bilder hinzugefügt",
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
    moodLeftKeepsRestText: () => "Keine Stimmung ist an.",
    moodStyleResetText: () => "Automatisch",
    songRemovedText: () => "Song entfernt",
    shuffledText: () => "",
    sortedByDateText: () => "",
    pairSplitText: () => "",
    pairRejoinedText: () => "",
    pairRejoinedSplitText: () => "",
    random: () => 0,
    chosenSongMarks: { remove: () => {} },
    automaticTitle: () => "Juli 2025",
    locale: () => "de-DE",
    focusOf: () => undefined,
  });
}

const noMarks = () => createStorageChosenSongMarks(createMemoryStorage(), () => {});

const noneSetAside = { forget: () => Promise.resolve() };

describe("deleteShownSlideshow", () => {
  it("closes the editor's undo toast before deleting, so no undo can bring the slideshow back", async () => {
    const toaster = new Toaster(new FakeScheduler());
    const store = new DeletionWatchingStore(toaster);
    await store.saveSlideshow(SHOW);
    const editor = editorOver(store, toaster);
    editor.remove("b");
    expect(toaster.current?.text).toBe("Bild entfernt");

    await deleteShownSlideshow(store, "show", editor, noMarks(), noneSetAside);

    expect(store.toastAtDeletion).toBeNull();
    expect(await store.listSlideshows()).toEqual([]);
  });

  it("forgets the slideshow's mark on its suggested song", async () => {
    const store = new MemoryLibraryStore();
    await store.saveSlideshow(SHOW);
    const marks = createStorageChosenSongMarks(createMemoryStorage(), () => {});
    marks.add("show");

    await deleteShownSlideshow(store, "show", null, marks, noneSetAside);

    expect(marks.has("show")).toBe(false);
  });

  it("forgets all that is kept for it: its running import and the pictures set aside", async () => {
    const store = new MemoryLibraryStore();
    await store.saveSlideshow(SHOW);
    const forgotten: string[] = [];
    const keeper = (name: string) => ({
      forget: (id: string) => Promise.resolve(void forgotten.push(`${name} ${id}`)),
    });

    await deleteShownSlideshow(
      store,
      "show",
      null,
      noMarks(),
      keeper("import"),
      keeper("set aside"),
    );

    expect(forgotten).toEqual(["import show", "set aside show"]);
  });

  it("counts a slideshow deleted meanwhile, e.g. in another tab, as deleted", async () => {
    const store = new MemoryLibraryStore();

    await expect(
      deleteShownSlideshow(store, "show", null, noMarks(), noneSetAside),
    ).resolves.toBeUndefined();
  });

  it("passes on any other failure", async () => {
    const store = new MemoryLibraryStore();
    const failure = new Error("disk gone");
    store.deleteSlideshow = () => Promise.reject(failure);

    await expect(deleteShownSlideshow(store, "show", null, noMarks(), noneSetAside)).rejects.toBe(
      failure,
    );
    expect(failure).not.toBeInstanceOf(SlideshowNotFoundError);
  });
});

describe("leaveWithToast", () => {
  it("goes back to the library first, then says why in a toast", () => {
    const toaster = new Toaster(new FakeScheduler());
    const events: string[] = [];
    toaster.subscribe((toast) => events.push(`toast ${toast?.text ?? "none"}`));

    leaveWithToast({ navigator: { back: () => events.push("back") }, toaster }, "Diashow gelöscht");

    expect(events).toEqual(["back", "toast Diashow gelöscht"]);
    expect(toaster.current?.tone).toBe("info");
  });
});
