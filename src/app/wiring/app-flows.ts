import type { AddPicturesSession } from "../add-pictures/add-pictures-session";
import { AddPicturesFlow } from "../add-pictures/add-pictures-flow";
import { isWholeZip } from "../../glissando-file/zip-reader";
import { refusalToast } from "../editing/edit-refusal";
import { ExportJob } from "../glissando-file/export-job";
import { OpenFlow } from "../glissando-file/open-flow";
import type { Translator } from "../i18n/translator";
import type { StoredSlideshow } from "../../library/stored-slideshow";
import { ImmichBrowsers } from "../immich/immich-browsers";
import { distinctTitleForCaptureRange } from "../../compose";
import { automaticTitleAmong, existingSlideshowsOf } from "../import/existing-slideshows";
import { ImportFlow } from "../import/import-flow";
import { DEVICE_HOME, SERVER_HOME } from "../import/import-session-types";
import type { ImportSession } from "../import/import-session";
import { SLIDESHOW_SCREEN } from "../navigation/route";
import type { AppServices } from "./services";
import { ServerCopyFlows } from "../server-library/server-copy-flows";
import { DemoSlideshowFlow } from "../start/demo-slideshow-flow";
import { ImmichSlideshowFlow } from "../start/immich-slideshow-flow";
import { NewSlideshowFlow } from "../start/new-slideshow-flow";
import { NewSlideshowSongs } from "../start/new-slideshow-song";
import { inBackground } from "../errors/background";

/** The app's long-running flows, wired to the services and worded by the translator. */
export function createAppFlows(
  services: AppServices,
  translator: Pick<Translator, "t" | "formatBytes" | "language">,
) {
  const { t, formatBytes } = translator;
  const automaticTitle = (slideshow: StoredSlideshow) =>
    automaticTitleAmong(services.store, slideshow, translator.language);
  const importFlow = new ImportFlow<ImportSession>({
    ...services,
    automaticTitle,
    readyText: (count) => t("import.ready", { pictures: t("units.pictures", { count }) }),
  });
  const songDevice = services.songIntake(DEVICE_HOME);
  const { serverLibrary } = services;
  const newSlideshowSongs = new NewSlideshowSongs({
    store: services.store,
    ...(songDevice.sampleMusic === undefined ? {} : { sampleMusic: songDevice.sampleMusic }),
    network: { isOnline: () => services.samplePreview?.network.isOnline() ?? false },
    storage: songDevice.storage,
    marks: services.chosenSongMarks,
    added: () => services.analysisPass.start(),
    server: {
      store: serverLibrary.store,
      storage: services.songIntake(SERVER_HOME).storage,
      added: () => services.serverAnalysisPass.start(),
    },
    log: (error) => services.log(error),
  });
  const newSlideshowFlow = new NewSlideshowFlow({
    ...services,
    newIntake: () => services.newImportSession().intake,
    language: () => translator.language,
    automaticTitle,
    chooseSong: (slideshowId) => inBackground(newSlideshowSongs.choose(slideshowId)),
    created: (...creation) => importFlow.createdFromLibrary(...creation),
    madeText: () => t("start.madeToast"),
    openLabel: () => t("start.openIt"),
  });
  const immichSlideshows = new ImmichSlideshowFlow({
    ...services,
    library: newSlideshowFlow,
    newIntake: () => services.newImportSession().intake,
    language: () => translator.language,
    automaticTitle: async ({ pictures }) =>
      distinctTitleForCaptureRange(
        pictures.map(({ capturedAt }) => capturedAt),
        translator.language,
        await existingSlideshowsOf({ device: services.store, server: serverLibrary.store }, true),
      ),
    createOnServer: (slideshow) => serverLibrary.createSlideshow(slideshow, []),
    chooseSong: (slideshowId) => inBackground(newSlideshowSongs.choose(slideshowId, SERVER_HOME)),
    show: (slideshowId) => importFlow.showNew(slideshowId),
    madeText: () => t("start.madeToast"),
    openLabel: () => t("start.openIt"),
    failedText: () => t("server.createFailed"),
  });
  const addFlow = new AddPicturesFlow<AddPicturesSession>({
    ...services,
    newSession: (slideshow, home) => services.newAddPicturesSession(slideshow, home),
    committed: (slideshowId) => services.cutOffImports.forget(slideshowId),
    goneText: () => t("slideshow.gone"),
    refusalToast: (reason) => refusalToast(reason, { t }),
  });
  const serverCopies = new ServerCopyFlows({
    serverLibrary: services.serverLibrary,
    deviceStore: services.store,
    toaster: services.toaster,
    open: (slideshowId) => services.navigator.open({ screen: SLIDESHOW_SCREEN, slideshowId }),
    addFiles: (copy, files) => addFlow.open(copy, DEVICE_HOME, files),
    reportError: services.reportError,
    log: services.log,
    translator,
  });
  const exportJob = new ExportJob({
    ...services,
    downloadedText: (fileName, bytes) =>
      t("glissandoFile.downloaded", { fileName, size: formatBytes(bytes) }),
    failedText: () => t("glissandoFile.exportFailed"),
    tryAgainLabel: () => t("glissandoFile.tryAgain"),
    nothingToSaveText: () => t("glissandoFile.nothingToSave"),
    listSlideshows: () => services.store.listSlideshows(),
  });
  const openFlow = new OpenFlow({
    ...services,
    afterCreate: () => inBackground(importFlow.afterCreate()),
    openedText: (title) => t("glissandoFile.opened", { title }),
    openedAsText: (title, original) => t("glissandoFile.openedAs", { title, original }),
    cancelledText: () => t("glissandoFile.cancelled"),
  });
  const { immich } = services;
  const immichBrowsers = new ImmichBrowsers({
    client: immich.client,
    reportUnavailable: (kind) => immich.availability.report(kind),
  });
  const demoSlideshowFlow = new DemoSlideshowFlow({
    url: services.demoSlideshow.config.url,
    download: services.demoSlideshow.download,
    connectivity: services.demoSlideshow.connectivity,
    openFile: (file) => inBackground(openFlow.open(file, "library")),
    isWholeFile: isWholeZip,
    toaster: services.toaster,
    failedText: () => t("start.demoLoadFailed"),
    log: (error) => services.log(error),
  });
  return {
    importFlow,
    newSlideshowFlow,
    immichSlideshows,
    newSlideshowSongs,
    addFlow,
    serverCopies,
    exportJob,
    openFlow,
    immichBrowsers,
    demoSlideshowFlow,
  };
}
