import { mount, unmount } from "svelte";
import App from "./app/App.svelte";
import { createErrorReporter, errorEventCause } from "./app/errors/error-reporter";
import { appContext } from "./app/wiring/app-context";
import { createWindowHistory, Navigator } from "./app/navigation/navigator";
import { parseFrameDeepLink } from "./app/frame/frame-deep-link";
import { browserClearDeepLinkHash, openDeepLinkedFrame } from "./app/frame/frame-startup-deep-link";
import { randomId } from "./app/wiring/random-id";
import { browserScreenShortEdge } from "./app/settings/playback-quality";
import { bootstrapSettings } from "./app/settings/bootstrap-settings";
import { createDeviceSettingsStores } from "./app/wiring/device-settings-stores";
import { browserScheduler } from "./ui-kit/scheduler";
import {
  handOverFromShell,
  requirePageElement,
  showInPlaceOfApp,
  showStartupFailure,
} from "./app/shell/app-shell";
import { createWhatsNew } from "./app/whatsnew/create-whats-new";
import { consumeFirstLaunch, createStorageFirstLaunchStore } from "./app/start/first-launch";
import {
  createStorageRefusalNoticeStore,
  PersistencePrompt,
} from "./app/storage/persistence-prompt";
import { Toaster } from "./app/toast/toaster";
import { createDownloader } from "./app/glissando-file/download-file";
import { browserLaunchQueue } from "./app/glissando-file/launched-files";
import { browserObjectUrls } from "./app/media/object-urls";
import { readClipPeaksWithMediabunny } from "./app/clip-editor/read-clip-peaks";
import { createSessionFactories } from "./app/wiring/session-factories";
import { browserSampleMusic } from "./app/sample-music/browser-sample-music";
import { freeStorageBytes } from "./library/free-storage";
import { browserClaimLocks } from "./app/import/claim-locks";
import { browserIntakePorts } from "./app/import/browser-intake-ports";
import { browserImmich } from "./immich/browser-immich";
import { deviceMediaLimitBytes, navigatorDeviceMemory } from "./library/device-media-limit";
import { createImmichReaders } from "./immich/immich-readers";
import { FocusPass } from "./library/focus-pass";
import { startCleanUp } from "./app/wiring/start-clean-up";
import { startBlackPosterRebuild } from "./app/wiring/black-poster-rebuild";
import { serializeFocusDetector } from "./library/serialized-focus-detector";
import type { IndexedDbLibraryStore } from "./library/indexeddb-store";
import { stampingComposedDuration } from "./app/composed-duration/duration-stamping-store";
import { isNewerVersionError, openLibraryStore } from "./library/indexeddb-open";
import { startFocusWorker, WorkerFocusDetector } from "./focus/worker-focus-detector";
import { requestPersistentStorage } from "./library/persistent-storage";
import { browserPwaPorts } from "./pwa/browser-pwa";
import { createStorageHintDismissalStore, PwaStatus } from "./pwa/pwa-status";
import { sweepPrivateExports, type PrivateExportStorage } from "./video-export";
import { browserHtmlExportDevice } from "./app/html-export/browser-html-export-device";
import { bundledFilePage } from "./file-page/browser/bundled-file-page";
import { browserVideoExportDevice } from "./app/video-export/browser-video-export-device";
import { createFrameServices } from "./app/frame/frame-services";
import { browserMediaDecoders } from "./glissando-file/browser/media-decoders";
import { decodeClipSound } from "./video-export/browser/decode-clip-sound";
import { createDemoSlideshowServices } from "./app/start/demo-slideshow-services";
import { wireMusic } from "./wire-music";
import { wireServer } from "./wire-server";

const { client: immichClient, availability: immichAvailability } = browserImmich(window);

const { settings, translator } = bootstrapSettings(window, document.documentElement);

const target = requirePageElement(document, "app");
const shell = requirePageElement(document, "app-shell");

const toaster = new Toaster(browserScheduler);
const logError = (error: unknown): void => console.error(error);
const reportError = createErrorReporter({
  log: logError,
  toaster,
  text: () => translator.current.t("common.unexpectedError"),
});
window.addEventListener("error", (event) => reportError(errorEventCause(event)));
window.addEventListener("unhandledrejection", (event) => reportError(event.reason));
immichAvailability.check().catch(reportError);

const refusalNotice = createStorageRefusalNoticeStore(window.localStorage);
// Before anything awaits, so the browser's install prompt is not missed.
const pwa = new PwaStatus(
  browserPwaPorts(window, {
    production: import.meta.env.PROD,
    hintDismissal: createStorageHintDismissalStore(window.localStorage),
    refusalTold: () => refusalNotice.wasShown(),
    onError: logError,
  }),
);
pwa.start().catch(reportError);

const reloadPage = (): void => window.location.reload();
const reloadAction = (): { label: string; run: () => void } => ({
  label: translator.current.t("common.reload"),
  run: reloadPage,
});

// A running show or frame is never cut off: the newer-version screen waits for the button there.
const reloadForNewerVersion = (): void => {
  const screen = navigator.route.screen;
  if (screen !== "player" && screen !== "frame") {
    reloadPage();
    return;
  }
  unmount(app)
    .then(() =>
      showInPlaceOfApp(target, translator.current.t("common.newerVersionOpen"), reloadAction()),
    )
    .catch(reportError);
};

// Rethrown so the error listener above reports it; the app stops here, the shell keeps the screen.
async function openLibraryOrShowFailure(appShell: HTMLElement): Promise<IndexedDbLibraryStore> {
  try {
    return await openLibraryStore(window.indexedDB, {
      onNewerVersion: reloadForNewerVersion,
      onBlocked: () => logError(new Error("The library upgrade waits for another tab to close")),
    });
  } catch (error) {
    if (isNewerVersionError(error)) {
      showStartupFailure(appShell, translator.current.t("common.newerVersionOpen"), reloadAction());
    } else {
      showStartupFailure(appShell, translator.current.t("common.storageUnavailable"));
    }
    throw error;
  }
}
const store = stampingComposedDuration(await openLibraryOrShowFailure(shell));
const newId = (): string => randomId(crypto);
const now = (): Date => new Date();
const random = (): number => Math.random();
// Reads __GLISSANDO_SAMPLE_MUSIC__ through browser-sample-music.ts, the constant's only reader.
const sampleMusicDependencies = { store, target: window, onError: logError };
const sampleMusic = browserSampleMusic(__GLISSANDO_SAMPLE_MUSIC__, sampleMusicDependencies);
const deviceStores = createDeviceSettingsStores(window.localStorage, logError);
const claimLocks = browserClaimLocks(window.navigator);
const deleteAbandonedMedia = startCleanUp({ ...deviceStores, store, claimLocks, now, reportError });
const privateExportStorage: PrivateExportStorage = {
  root: () => window.navigator.storage.getDirectory(),
  locks: "locks" in window.navigator ? window.navigator.locks : null,
  newId,
};
// Exports a crash or a closed tab left behind (video_export/WRITING_THE_FILE.md).
sweepPrivateExports(privateExportStorage).catch(logError);

// One worker, never both passes at once, the device pass always first (ADR-0041).
const { primary: deviceFocusDetector, secondary: serverFocusDetector } = serializeFocusDetector(
  new WorkerFocusDetector(startFocusWorker, browserScheduler),
);
const focusPass = new FocusPass({
  store,
  detector: deviceFocusDetector,
  log: logError,
  reportError,
});
focusPass.start();
const freeBytes = (): Promise<number | null> => freeStorageBytes(window.navigator.storage);
const maxMediaBytes = deviceMediaLimitBytes(navigatorDeviceMemory(window.navigator));
const download = createDownloader({
  document,
  urls: browserObjectUrls,
  scheduler: browserScheduler,
});

const immichReaders = createImmichReaders(
  immichClient,
  immichAvailability,
  logError,
  maxMediaBytes,
);
startBlackPosterRebuild({
  store,
  decode: immichReaders.decode,
  onRebuilt: (pictureIds) => focusPass.lookAgain(pictureIds),
  log: logError,
}).catch(reportError);

// Read before the navigator exists, so its own first route is never raced by this one.
const deepLinkedFrameAlbumId = parseFrameDeepLink(window.location.hash);
const navigator = new Navigator(createWindowHistory(window));

const server = wireServer(window, {
  deviceStore: store,
  immichClient,
  immichAvailability,
  immichReaders,
  focusDetector: serverFocusDetector,
  navigator,
  scheduler: browserScheduler,
  onShareTurnedOff: () =>
    toaster.show({ text: translator.current.t("share.turnedOff"), tone: "info" }),
  newId,
  now,
  log: logError,
  reportError,
});
if (deepLinkedFrameAlbumId !== null) {
  openDeepLinkedFrame(
    deepLinkedFrameAlbumId,
    server.serverLibrary.availability,
    navigator,
    browserClearDeepLinkHash(window),
  );
}

const music = wireMusic(
  {
    store,
    serverStore: server.serverLibrary.store,
    log: logError,
    reportError,
  },
  browserScheduler,
);

const intakePorts = browserIntakePorts({
  maxVideoBytes: maxMediaBytes,
  immichClient,
  immichReaders,
  claimLocks,
  newId,
  now,
  onError: reportError,
  log: logError,
  toaster,
  scheduler: browserScheduler,
  translator,
});

const demoSlideshow = createDemoSlideshowServices(window);

const services = {
  store,
  navigator,
  toaster,
  reportError,
  settings,
  persistencePrompt: new PersistencePrompt(
    () => requestPersistentStorage(window.navigator.storage),
    refusalNotice,
  ),
  pwa,
  appAddress: window.location.origin,
  build: __GLISSANDO_BUILD_INFO__,
  whatsNew: createWhatsNew(window.localStorage, __GLISSANDO_BUILD_INFO__, logError),
  launchQueue: browserLaunchQueue(window),
  musicOutput: music.musicOutput,
  decodeClipSound,
  musicAudio: music.musicAudio,
  readClipPeaks: readClipPeaksWithMediabunny,
  focusPass,
  serverFocusPass: server.serverFocusPass,
  analysisPass: music.analysisPass,
  serverAnalysisPass: music.serverAnalysisPass,
  immich: { client: immichClient, availability: immichAvailability },
  serverLibrary: server.serverLibrary,
  ...createSessionFactories({
    store,
    serverLibrary: server.serverLibrary,
    serverLibraryForAdding: server.serverLibraryForAdding,
    intakePorts,
    sampleMusic,
    newId,
    now,
    log: logError,
  }),
  newId,
  now,
  random,
  screenShortEdge: () => browserScreenShortEdge(window),
  deleteAbandonedMedia,
  log: logError,
  freeBytes,
  maxMediaBytes,
  mediaDecoders: browserMediaDecoders(logError),
  download,
  videoExport: browserVideoExportDevice({
    window,
    privateStorage: privateExportStorage,
    freeBytes,
    download,
    log: logError,
  }),
  htmlExport: browserHtmlExportDevice({ window, download, log: logError }),
  playerPage: bundledFilePage,
  ...server.sessions,
  newLinkListSession: server.newLinkListSession,
  reload: () => window.location.reload(),
  ...createFrameServices(window, browserScheduler, logError),
  demoSlideshow,
  ...sampleMusic,
  ...deviceStores,
};

const playStartAnimation = consumeFirstLaunch(createStorageFirstLaunchStore(window.localStorage));
const app = mount(App, {
  target,
  props: { services, playStartAnimation },
  context: appContext(translator, services.navigator),
});
handOverFromShell(shell).catch(reportError);
