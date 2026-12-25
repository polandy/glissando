<script lang="ts">
  import { initialOf } from "./components/initial-of";
  import { onMount } from "svelte";
  import { statusBarView, type PwaState } from "../pwa/status-bar-view";
  import type { ImmichAvailabilityState } from "../immich/immich-availability";
  import { createAppActions } from "./wiring/app-actions";
  import type { AddedPictures } from "./add-pictures/add-pictures-flow";
  import type { AddPicturesSession } from "./add-pictures/add-pictures-session";
  import { createAppFlows } from "./wiring/app-flows";
  import { subscribeAppState } from "./wiring/app-subscriptions";
  import AppOverlays from "./AppOverlays.svelte";
  import type { ExportProgress } from "./glissando-file/export-job";
  import { runningInHeader, setExportStatus } from "./glissando-file/export-status";
  import { setFocusSearchStatus } from "./focus/focus-search-status";
  import type { OpenFlowState, OpenOrigin } from "./glissando-file/open-flow";
  import { getTranslator } from "./i18n/context";
  import ImportRoute from "./import/ImportRoute.svelte";
  import type { ImportSession } from "./import/import-session";
  import { TV_SCREEN, type Route } from "./navigation/route";
  import { startPlaying } from "./navigation/start-playing";
  import type { PwaSheetContent } from "./pwa/pwa-sheet-content";
  import StatusBar from "./pwa/StatusBar.svelte";
  import HomeRoutes from "./routes/HomeRoutes.svelte";
  import IntakeRoutes from "./routes/IntakeRoutes.svelte";
  import SlideshowRoute from "./routes/SlideshowRoute.svelte";
  import { leaveWithToast } from "./routes/slideshow-exits";
  import { existingSlideshowsOf } from "./import/existing-slideshows";
  import { openedSlideshowOf } from "./routes/opened-slideshow";
  import RouteSkeleton from "./routes/RouteSkeleton.svelte";
  import { serverRouteStore, type RouteStore } from "./routes/slideshow-home";
  import type { SlideshowHome } from "./routes/slideshow-storage";
  import type { AppServices } from "./wiring/services";
  import type { SettingsState } from "./settings/app-settings";
  import { effectivePlaybackQuality } from "./settings/playback-quality";
  import type { ToastMessage } from "./toast/toaster";
  import { ServerCopyFlows } from "./server-library/server-copy-flows";
  import type { ServerLibraryState } from "../server-library/server-library-availability";
  import type { RunningSearch } from "../library/running-search";
  import { inBackground } from "./errors/background";

  let { services, playStartAnimation }: { services: AppServices; playStartAnimation: boolean } =
    $props();

  // The services are wired once, by the composition root.
  const { store, navigator, toaster, reportError, settings, newId, now, random, pwa, immich } =
    initialOf(() => services);
  const translator = getTranslator();
  const { t } = translator;
  const flows = initialOf(() => createAppFlows(services, translator));
  const { importFlow, addFlow, exportJob, openFlow, immichBrowsers, demoSlideshowFlow } = flows;

  const serverCopies = initialOf(
    () =>
      new ServerCopyFlows({
        serverLibrary: services.serverLibrary,
        deviceStore: store,
        toaster,
        open: (slideshowId) => navigator.open({ screen: "slideshow", slideshowId }),
        addFiles: (copy, files) => addFlow.open(copy, "device", files),
        reportError,
        log: services.log,
        translator,
      }),
  );
  const serverRoute = initialOf(() => serverRouteStore(services.serverLibrary.store));
  const openedSlideshow = openedSlideshowOf({
    device: store,
    server: serverRoute,
    reportError,
    leave: () => navigator.back(),
  });
  let serverState = $state.raw<ServerLibraryState>(
    initialOf(() => services.serverLibrary.availability.state),
  );
  let frameCardShown = $state(initialOf(() => services.frameCardPreference.shown));

  let route = $state.raw<Route>(navigator.route);
  let exportProgress = $state.raw<ExportProgress | null>(null);
  let serverCopyProgress = $state.raw<readonly ExportProgress[]>([]);
  let openState = $state.raw<OpenFlowState>(openFlow.state);
  setExportStatus({
    get running() {
      return runningInHeader(exportProgress, serverCopyProgress);
    },
  });
  let focusSearch = $state.raw<RunningSearch | null>(null);
  setFocusSearchStatus({
    get current() {
      return focusSearch;
    },
  });
  let toast = $state.raw<ToastMessage | null>(toaster.current);
  let settingsState = $state.raw<SettingsState>(settings.state);
  let importSession = $state.raw<ImportSession | null>(null);
  let addSession = $state.raw<AddPicturesSession | null>(null);
  let added = $state.raw<AddedPictures | null>(null);
  let immichState = $state.raw<ImmichAvailabilityState>(immich.availability.state);
  let pwaState = $state.raw<PwaState>(pwa.state);
  let pwaSheet = $state.raw<PwaSheetContent | null>(null);
  // The logo animates on the first launch only, not on every return to the start screen.
  let logoPlays = $state(initialOf(() => playStartAnimation));

  onMount(() =>
    subscribeAppState(
      services,
      { importFlow, addFlow, exportJob, openFlow, serverCopies },
      {
        setRoute: (next) => (route = next),
        stopLogoPlaying: () => (logoPlays = false),
        setToast: (next) => (toast = next),
        setSettingsState: (next) => (settingsState = next),
        setExportProgress: (next) => (exportProgress = next),
        setServerCopies: (next) => (serverCopyProgress = next),
        setFocusSearch: (next) => (focusSearch = next),
        setOpenState: (next) => (openState = next),
        setImportSession: (session) => (importSession = session),
        setAddState: (session, pictures) => {
          addSession = session;
          added = pictures;
        },
        setPwaState: (next) => (pwaState = next),
        setImmichState: (next) => (immichState = next),
        setServerState: (next) => {
          serverState = next;
          if (next.kind === "incompatible")
            toaster.show({ text: t(`server.${next.mismatch}`), tone: "error" });
        },
        setFrameCardShown: (next) => (frameCardShown = next),
      },
      () => route,
    ),
  );

  const noticeFor = (origin: OpenOrigin) =>
    openState.notice?.origin === origin ? openState.notice : null;

  const actions = initialOf(() => createAppActions(services, t, (sheet) => (pwaSheet = sheet)));
  const serverMemory = initialOf(() => services.serverLibrary.memory);
  let rememberedHome = $state<SlideshowHome>(serverMemory.newSlideshowHome());

  function homeChosen(home: SlideshowHome): void {
    rememberedHome = home;
    serverMemory.rememberNewSlideshowHome(home);
  }

  /** A server slideshow's pictures in the making are linked: their media is Immich's. */
  const importStore = (): RouteStore =>
    importSession?.choices.current().home === "server" ? serverRoute : store;

  const existingSlideshows = () =>
    existingSlideshowsOf(
      { device: store, server: serverRoute },
      importSession?.choices.current().home === "server",
    );
</script>

{#snippet statusBar()}
  <StatusBar
    view={statusBarView(pwaState)}
    onAction={actions.statusBarAction}
    onDismissHint={() => pwa.dismissHint()}
  />
{/snippet}

{#if route.screen === "start" || route.screen === "settings" || route.screen === "frame" || route.screen === "frameSetup"}
  <HomeRoutes
    {route}
    {services}
    {importFlow}
    newSlideshowFlow={flows.newSlideshowFlow}
    {openFlow}
    {actions}
    {statusBar}
    {logoPlays}
    {pwaState}
    {serverState}
    {frameCardShown}
    {settingsState}
    {immichState}
    notice={noticeFor("library")}
    onDismissNotice={() => openFlow.dismissNotice()}
    demoSlideshow={demoSlideshowFlow}
    onSaveAsFile={(slideshowId) => inBackground(exportJob.start(slideshowId))}
    onSaveAll={() => inBackground(exportJob.startAll())}
  />
{:else if route.screen === "import" && importSession !== null}
  <ImportRoute
    step={route.step}
    session={importSession}
    loadExistingSlideshows={existingSlideshows}
    loadThumbnail={(id) => importStore().thumbnailBlob(id)}
    loadPicture={(id) => importStore().playbackPictureBlob(id)}
    onError={reportError}
    serverOn={serverState.kind === "on"}
    {rememberedHome}
    onHomeChosen={homeChosen}
    onCreateFailed={actions.createFailed}
    onToMusic={() => navigator.open({ screen: "import", step: "music" })}
    onBack={() => navigator.back()}
    guardLeave={(guard) => navigator.guardLeave(guard)}
    onDiscard={(leave) => inBackground(importFlow.discard(leave))}
    onCreated={(slideshow) => inBackground(importFlow.created(slideshow))}
    onOpenFile={(file) => inBackground(openFlow.open(file, "pictures"))}
    notice={noticeFor("pictures")}
    onDismissNotice={() => openFlow.dismissNotice()}
    onReload={services.reload}
    immich={immichState}
    onOpenImmich={() => navigator.open({ screen: "immich", opened: null, slideshowId: null })}
    onImmichSettings={() => navigator.open({ screen: "settings" })}
    samplePreview={services.samplePreview}
    {toaster}
  />
{:else if route.screen === "add" || route.screen === "immich"}
  <IntakeRoutes
    {route}
    {importSession}
    {addSession}
    {addFlow}
    {immichBrowsers}
    {services}
    {immichState}
    onCopyAndAdd={(slideshow, files) => inBackground(serverCopies.keepCopyAndAdd(slideshow, files))}
  />
{:else if route.screen === "slideshow" || route.screen === "player" || route.screen === "picture" || route.screen === "music" || route.screen === TV_SCREEN}
  {@const slideshowId = route.slideshowId}
  {#key slideshowId}
    {#await openedSlideshow(slideshowId)}
      <RouteSkeleton variant="strip" />
    {:then opened}
      {@const onDevice = opened.home === "device"}
      {@const pulsePlay = importFlow.takePlayPulse(slideshowId)}
      <SlideshowRoute
        store={opened.store}
        focusPass={onDevice ? services.focusPass : services.serverFocusPass}
        analysisPass={onDevice ? services.analysisPass : services.serverAnalysisPass}
        {toaster}
        {newId}
        {now}
        {random}
        {slideshowId}
        {exportProgress}
        onExport={() => exportJob.start(slideshowId, opened.store)}
        videoExport={services.videoExport}
        htmlExport={services.htmlExport}
        playing={route.screen === "player" ? { pictureId: route.pictureId ?? null } : null}
        {pulsePlay}
        playbackQuality={effectivePlaybackQuality(
          settingsState.playbackQuality,
          services.screenShortEdge(),
        )}
        editingPictureId={route.screen === "picture" ? route.pictureId : null}
        editingMusic={route.screen === "music"}
        showingTv={route.screen === TV_SCREEN}
        musicAudio={services.musicAudio}
        musicOutput={services.musicOutput}
        decodeClipSound={services.decodeClipSound}
        readClipPeaks={services.readClipPeaks}
        songIntake={services.songIntake(opened.home)}
        samplePreview={services.samplePreview}
        fineSettingsFold={services.fineSettingsFold}
        musicEditorDetails={services.musicEditorDetails}
        chosenSongMarks={services.chosenSongMarks}
        setAside={importFlow.setAside}
        skippedFiles={importFlow.skippedFiles}
        runningImports={importFlow.running}
        newSlideshowSongs={flows.newSlideshowSongs}
        onBack={() => navigator.back()}
        onPlay={() => startPlaying(services, slideshowId)}
        onPlayFrom={(pictureId) => startPlaying(services, slideshowId, pictureId)}
        onAddPictures={(slideshow) => addFlow.open(slideshow, opened.home)}
        addedPictureIds={added?.slideshowId === slideshowId ? added.pictureIds : []}
        onEdit={(pictureId) => navigator.open({ screen: "picture", slideshowId, pictureId })}
        onEditMusic={() => navigator.open({ screen: "music", slideshowId })}
        onDeleted={() => leaveWithToast({ navigator, toaster }, t("slideshow.deleted"))}
        onGone={() => leaveWithToast({ navigator, toaster }, t("slideshow.gone"))}
        onError={reportError}
        log={services.log}
        home={opened.home}
        serverOn={serverState.kind === "on"}
        onKeepCopy={(slideshow) => inBackground(serverCopies.keepCopy(slideshow))}
        onSaveOnServer={(slideshow) => inBackground(serverCopies.saveOnServer(slideshow))}
        serverSessions={services}
      />
    {:catch}
      <!-- A failed lookup has already left for the parent screen. -->
    {/await}
  {/key}
{/if}

<AppOverlays
  {openState}
  {toast}
  {pwaSheet}
  onCancelOpen={() => openFlow.cancel()}
  onToastAction={() => toaster.act()}
  onDismissToast={() => toaster.dismiss()}
  onInstall={actions.install}
  onClosePwaSheet={() => (pwaSheet = null)}
  tvAtStart={services.tvAtStart}
/>
