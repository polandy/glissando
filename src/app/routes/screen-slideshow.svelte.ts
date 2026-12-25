import type { FocusPass } from "../../library/focus-pass";
import { SlideshowNotFoundError, type LibraryStore } from "../../library/library-store";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import type { SlideshowEditor } from "../editing/slideshow-editor";
import type { CutOffImports } from "../import/cut-off-imports";
import type { SlideshowEdit } from "../import/running-import";
import type { RunningImports } from "../import/running-imports";
import type { SetAsideHandover } from "../import/set-aside-handover";
import type { SkippedFilesHandover } from "../import/skipped-files-handover";
import type { NewSlideshowSongs } from "../start/new-slideshow-song";
import type { Translator } from "../i18n/translator";
import type { CutOffOffer } from "../screens/slideshow/cut-off-offer";
import type { ImportOffer } from "../screens/slideshow/import-offer";
import type { SkippedOffer } from "../screens/slideshow/skipped-offer";
import { loadSlideshowScreen } from "./route-loading";
import { createScreenEditor, type ScreenEditorPorts } from "./screen-editor";
import type { ScreenFocus } from "./screen-focus.svelte";
import { ScreenSetAside } from "./screen-set-aside.svelte";
import type { ScreenThumbnails } from "./screen-thumbnails.svelte";

/** What the slideshow screen hands its loaded slideshow: where it comes from and who is told. */
export interface ScreenSlideshowPorts {
  readonly store: ScreenEditorPorts["store"] &
    Parameters<typeof loadSlideshowScreen>[0] &
    Pick<LibraryStore, "thumbnailBlob">;
  readonly slideshowId: string;
  readonly translator: Translator;
  readonly thumbnails: Pick<ScreenThumbnails, "get" | "urls">;
  readonly focus: Pick<ScreenFocus, "current" | "load">;
  readonly editorPorts: Omit<ScreenEditorPorts, "store" | "focusOf">;
  /** The pictures the import set aside, by slideshow. */
  readonly setAside: SetAsideHandover;
  /** The files the import left out, by slideshow. */
  readonly skippedFiles: SkippedFilesHandover;
  /** The import that may still bring in this slideshow's pictures. */
  readonly runningImports: RunningImports;
  /** The imports that ended with their tab. */
  readonly cutOffImports: CutOffImports;
  /** The song that may still be on its way to this slideshow. */
  readonly newSlideshowSongs: Pick<NewSlideshowSongs, "isComing" | "subscribe" | "follow">;
  readonly focusPass: Pick<FocusPass, "lookAgain">;
  /** The pictures just added, whose adding the editor offers to undo. */
  readonly addedPictureIds: readonly string[];
  readonly onBack: () => void;
  readonly onError: (error: unknown) => void;
  /** Aborted once the screen is left. */
  readonly left: AbortSignal;
}

/** The slideshow the screen shows: stored as loaded and as edited since, with its editor. */
export class ScreenSlideshow {
  stored = $state.raw<StoredSlideshow | null>(null);
  editor = $state.raw<SlideshowEditor | null>(null);
  saving = $state(false);
  /** A song is being chosen for this slideshow. */
  songComing = $state(false);
  /** The files the import left out, until acknowledged. */
  skipped = $state.raw<SkippedOffer>();
  readonly setAside: ScreenSetAside;
  readonly #ports: ScreenSlideshowPorts;
  /** The import still running, or how it ended while that is to be told. */
  importing = $state.raw<ImportOffer>();
  /** The import that was cut off, until the user has decided on it. */
  cutOff = $state.raw<CutOffOffer>();
  readonly #unfollow: readonly (() => void)[];
  /** What the import changed while the slideshow was still loading. */
  #early: SlideshowEdit[] = [];

  constructor(ports: ScreenSlideshowPorts) {
    this.#ports = ports;
    this.setAside = new ScreenSetAside({
      ...ports,
      handover: ports.setAside,
      editor: () => this.editor,
    });
    const { runningImports, cutOffImports, newSlideshowSongs, skippedFiles, slideshowId } = ports;
    this.#readSkipped();
    this.#unfollow = [
      this.setAside.follow(),
      skippedFiles.subscribe(() => this.#readSkipped()),
      cutOffImports.subscribe(() => this.#readCutOff()),
      runningImports.subscribe(() => this.#readImport()),
      runningImports.follow(slideshowId, (edit) => this.#takeOver(edit)),
      newSlideshowSongs.subscribe(
        () => (this.songComing = newSlideshowSongs.isComing(slideshowId)),
      ),
      newSlideshowSongs.follow(slideshowId, (edit) => this.#takeOver(edit)),
    ];
  }

  /** Loads the slideshow and opens its editor; a slideshow gone leaves the screen. */
  load(): void {
    const { store, slideshowId, thumbnails, translator, focus, left } = this.#ports;
    const alsoShown = this.setAside.pictureIds;
    loadSlideshowScreen(
      store,
      slideshowId,
      thumbnails.urls,
      translator.language,
      left,
      alsoShown,
    ).then(
      (loaded) => {
        if (loaded === null) return;
        focus.load(loaded.stored);
        this.stored = loaded.stored;
        const editor = createScreenEditor(
          loaded.stored,
          {
            ...this.#ports.editorPorts,
            store,
            focusOf: (pictureId) => focus.current.found.get(pictureId),
          },
          translator,
        );
        this.editor = editor;
        editor.subscribe((edited) => (this.stored = edited));
        editor.subscribeSaving((isSaving) => (this.saving = isSaving));
        for (const edit of this.#early.splice(0)) this.#takeOver(edit);
        // Pictures set aside while loading.
        thumbnails.urls.add(this.setAside.pictureIds);
        if (this.#ports.addedPictureIds.length > 0) {
          editor.offerAddUndo(this.#ports.addedPictureIds);
        }
      },
      (error: unknown) => {
        if (error instanceof SlideshowNotFoundError) this.#ports.onBack();
        else this.#ports.onError(error);
      },
    );
  }

  #takeOver(edit: SlideshowEdit): void {
    if (this.editor === null) {
      this.#early.push(edit);
      return;
    }
    this.editor.takeOver(edit);
    this.#ports.thumbnails.urls.add(this.stored?.pictures.map(({ id }) => id) ?? []);
  }

  #readImport(): void {
    const { runningImports, slideshowId } = this.#ports;
    const state = runningImports.stateOf(slideshowId);
    this.importing =
      state.progress === null && state.storageFull === null
        ? undefined
        : {
            ...state,
            onStop: () => runningImports.stop(slideshowId),
            onDismissStorageFull: () => runningImports.dismissStorageFull(slideshowId),
          };
  }

  #readCutOff(): void {
    const { cutOffImports, slideshowId } = this.#ports;
    const count = cutOffImports.missingFrom(slideshowId);
    this.cutOff =
      count === 0 ? undefined : { count, onLeave: () => cutOffImports.forget(slideshowId) };
  }

  #readSkipped(): void {
    const { skippedFiles, slideshowId } = this.#ports;
    const videos = skippedFiles.videosOf(slideshowId);
    if (videos === null) return;
    const groups = skippedFiles.groupsOf(slideshowId);
    this.skipped = { groups, videos, onAcknowledge: () => this.#forgetSkipped() };
  }

  #forgetSkipped(): void {
    this.#ports.skippedFiles.forget(this.#ports.slideshowId);
    this.skipped = undefined;
  }

  /** Rereads the stamped length, which the store restamps when a song's beats are found. */
  refreshDuration(): void {
    const { store, slideshowId, left } = this.#ports;
    store.getSlideshow(slideshowId).then(
      (stored) => {
        if (!left.aborted) this.editor?.adoptDurationStamp(stored);
      },
      (error: unknown) => {
        if (!(error instanceof SlideshowNotFoundError)) this.#ports.onError(error);
      },
    );
  }

  dispose(): void {
    for (const unfollow of this.#unfollow) unfollow();
    this.editor?.dispose();
  }
}
