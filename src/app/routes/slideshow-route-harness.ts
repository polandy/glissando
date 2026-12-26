import { FakeReachability } from "../server-library/testing/fake-reachability";
import { createStorageChosenSongMarks } from "../sample-music/chosen-song-marks";
import { songIntakeStoringIn } from "../music-editor/testing/song-intake-device";
import { createStorageMusicEditorDetailsStore } from "../music-editor/music-editor-details";
import { createStorageFineSettingsFoldStore } from "../screens/slideshow/fine-settings-fold";
import { createMemoryStorage } from "../testing/memory-storage";
import { analysisPassFindingNone } from "../../library/testing/music-analysis-pass-finding-none";
import type { FocusPass } from "../../library/focus-pass";
import { createStorageCutOffImports } from "../import/cut-off-imports";
import { RunningImports } from "../import/running-imports";
import type { NewSlideshowSongs } from "../start/new-slideshow-song";
import { SetAsideHandover } from "../import/set-aside-handover";
import { SkippedFilesHandover } from "../import/skipped-files-handover";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { MemoryLibraryStore } from "../../library/testing/memory-store";
import { MusicOutput } from "../../player";
import { browserMusicEditorAudio } from "../music-editor/music-editor-audio";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { createMountSlot, storedPicture } from "../testing/picture-fixtures";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { reactiveProps } from "../testing/reactive-props.svelte";
import { fakeTvRemotes } from "../tv-remote/testing/fake-remote-api";
import { Toaster } from "../toast/toaster";
import SlideshowRoute from "./SlideshowRoute.svelte";
import { fakeHtmlExportDevice } from "../html-export/testing/fake-html-export-ports";
import { FakeExportPorts } from "../video-export/testing/fake-export-ports";
import { fakeDeviceCopySession } from "../share-link/testing/fake-device-copy-session";

/** Two pictures, "a" and "b"; the stored pictures are empty blobs, never real photos. */
const SHOW: StoredSlideshow = {
  id: "show",
  title: "Juli 2025",
  createdAt: "2025-07-02T00:00:00Z",
  pictures: ["a", "b"].map((id) => storedPicture(id)),
  secondsPerPicture: 5,
  songs: [],
};

const NOW = new Date("2026-10-08T12:00:00Z");

const mountSlot = createMountSlot();

/** Unmounts the route the last `mountRoute` mounted. */
export function unmountRoute(): void {
  mountSlot.release();
}

/** A store holding `SHOW`, its pictures as empty blobs. */
export async function storeWithShow(): Promise<MemoryLibraryStore> {
  const store = new MemoryLibraryStore();
  for (const picture of SHOW.pictures) {
    await store.putPicture(picture.id, { display: new Blob([]), thumbnail: new Blob([]) });
  }
  await store.saveSlideshow(SHOW);
  return store;
}

/** The slideshow route on `SHOW`, with the picture editor open on `editingPictureId`. */
export function mountRoute(
  store: MemoryLibraryStore,
  focusPass: Pick<FocusPass, "state" | "subscribe" | "lookAgain">,
  editingPictureId: string | null,
  setAside = new SetAsideHandover({
    store,
    newId: () => "claim-set-aside",
    now: () => NOW,
    reportError: (error) => {
      throw error;
    },
  }),
  skippedFiles = new SkippedFilesHandover(),
  /** The imports of an app whose screen was left before. */
  earlierImports?: RunningImports,
  newSlideshowSongs: Pick<NewSlideshowSongs, "isComing" | "subscribe" | "follow"> = {
    isComing: () => false,
    subscribe: () => () => {},
    follow: () => () => {},
  },
  cutOffImports = createStorageCutOffImports(createMemoryStorage(), () => {}),
) {
  const errors: unknown[] = [];
  /** What each draw of the route's `random` returned, in order. */
  const randomDraws: number[] = [];
  /** The slideshows whose screen opened adding pictures. */
  const addingTo: string[] = [];
  /** The slideshows whose link a deletion turned off. */
  const linksForgotten: string[] = [];
  const toaster = new Toaster(new FakeScheduler());
  const musicOutput = new MusicOutput(() => null);
  const runningImports =
    earlierImports ??
    new RunningImports({
      store,
      setAside,
      skippedFiles,
      automaticTitle: ({ title }) => Promise.resolve(title),
      toaster,
      readyText: (count) => `ready ${String(count)}`,
      focusPass: { start: () => {} },
      deleteAbandonedMedia: () => {},
      reportError: (error) => errors.push(error),
    });
  const props = reactiveProps({
    store,
    focusPass,
    runningImports,
    setAside,
    skippedFiles,
    cutOffImports,
    // Never settles, as with a Glissando server that does not answer: no screen may wait on it.
    deviceLinks: {
      forget: (id: string) => (linksForgotten.push(id), new Promise<void>(() => {})),
    },
    analysisPass: analysisPassFindingNone(store),
    toaster,
    newId: () => "claim-1",
    now: () => NOW,
    random: () => {
      randomDraws.push(0);
      return 0;
    },
    playbackQuality: "1440" as const,
    slideshowId: SHOW.id,
    exportProgress: null,
    onExport: () => Promise.resolve("saved" as const),
    videoExport: new FakeExportPorts(),
    htmlExport: fakeHtmlExportDevice(),
    playing: null,
    editingPictureId,
    editingMusic: false,
    showingTv: false,
    musicAudio: browserMusicEditorAudio(musicOutput),
    musicOutput,
    decodeClipSound: () => Promise.resolve(null),
    readClipPeaks: () => new Promise<void>(() => {}),
    songIntake: songIntakeStoringIn(store, (error) => errors.push(error)),
    onBack: () => {},
    onPlay: () => {},
    onPlayFrom: () => {},
    onAddPictures: ({ id }: StoredSlideshow) => void addingTo.push(id),
    addedPictureIds: [],
    onEdit: () => {},
    onEditMusic: () => {},
    onDeleted: () => {},
    onGone: () => {},
    onError: (error: unknown) => errors.push(error),
    log: (error: unknown) => errors.push(error),
    home: "device" as const,
    serverOn: false,
    onKeepCopy: () => {},
    onSaveOnServer: () => {},
    fineSettingsFold: createStorageFineSettingsFoldStore(createMemoryStorage()),
    musicEditorDetails: createStorageMusicEditorDetailsStore(createMemoryStorage()),
    newSlideshowSongs,
    chosenSongMarks: createStorageChosenSongMarks(createMemoryStorage(), () => {}),
    serverSessions: {
      reachability: new FakeReachability(),
      newShareLinkSession: (): never => {
        throw new Error("a device slideshow has no link to share");
      },
      newTvSession: (): never => {
        throw new Error("a device slideshow is not shown on a TV from its screen");
      },
      newDeviceCopySession: () => fakeDeviceCopySession().session,
      tvRemotes: fakeTvRemotes().remotes,
    },
  });
  const mounted = mountWithTranslator(SlideshowRoute, props);
  mountSlot.hold(mounted.destroy);
  return {
    target: mounted.target,
    props,
    errors,
    toaster,
    randomDraws,
    runningImports,
    addingTo,
    linksForgotten,
  };
}
