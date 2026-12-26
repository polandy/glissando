<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ImmichAvailabilityState } from "../../immich/immich-availability";
  import type { ServerLibraryState } from "../../server-library/server-library-availability";
  import type { AppActions } from "../wiring/app-actions";
  import type { OpenFlow, OpenNotice } from "../glissando-file/open-flow";
  import type { ImportFlow } from "../import/import-flow";
  import {
    FRAME_SCREEN,
    isSettingsSheet,
    LINKS_ROUTE,
    LINKS_SCREEN,
    START_ROUTE,
    type Route,
  } from "../navigation/route";
  import type { PwaState } from "../../pwa/status-bar-view";
  import FrameRoutes from "../frame/FrameRoutes.svelte";
  import type { AppServices } from "../wiring/services";
  import type { SettingsState } from "../settings/app-settings";
  import type { DemoSlideshowFlow } from "../start/demo-slideshow-flow";
  import SettingsSheet from "../settings/SettingsSheet.svelte";
  import { immichBox } from "../immich/immich-view";
  import type { NewSlideshowFlow } from "../start/new-slideshow-flow";
  import type { NewSlideshowState } from "../start/new-slideshow-state";
  import { DEVICE_HOME, SERVER_HOME } from "../import/slideshow-homes";
  import type { ImmichSlideshowFlow } from "../start/immich-slideshow-flow";
  import NewSlideshowEntry from "../start/NewSlideshowEntry.svelte";
  import { initialOf } from "../components/initial-of";
  import { getTranslator } from "../i18n/context";
  import { linkToasts } from "../link-list/link-toasts";
  import StartRoute from "./StartRoute.svelte";
  import { inBackground } from "../errors/background";

  /** The start screen, its settings sheet and the picture-frame set-up, by `route.screen`. */
  let {
    route,
    services,
    importFlow,
    newSlideshowFlow,
    immichSlideshows,
    openFlow,
    actions,
    statusBar,
    logoPlays,
    pwaState,
    workUnfinished,
    serverState,
    frameCardShown,
    settingsState,
    immichState,
    notice,
    onDismissNotice,
    demoSlideshow,
    onSaveAsFile,
    onSaveAll,
  }: {
    route: Extract<Route, { screen: "start" | "settings" | "links" | "frame" | "frameSetup" }>;
    services: AppServices;
    importFlow: ImportFlow;
    newSlideshowFlow: NewSlideshowFlow;
    immichSlideshows: ImmichSlideshowFlow;
    openFlow: OpenFlow;
    actions: AppActions;
    statusBar: Snippet;
    logoPlays: boolean;
    pwaState: PwaState;
    /** An import, an export or a kept selection that a reload would lose. */
    workUnfinished: boolean;
    serverState: ServerLibraryState;
    frameCardShown: boolean;
    settingsState: SettingsState;
    immichState: ImmichAvailabilityState;
    notice: OpenNotice | null;
    onDismissNotice: () => void;
    demoSlideshow: DemoSlideshowFlow;
    onSaveAsFile: (slideshowId: string) => void;
    /** Settings: save every slideshow on this device as one ZIP. */
    onSaveAll: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  const { store, serverLibrary, navigator, reportError, settings, pwa, immich } = services;
  const serverOn = $derived(serverState.kind === "on");
  const listToasts = linkToasts(
    initialOf(() => services.toaster),
    getTranslator().t,
  );
  let entry: ReturnType<typeof NewSlideshowEntry> | undefined = $state();
  let newSlideshow = $state.raw<NewSlideshowState>(initialOf(() => newSlideshowFlow.state));
  $effect(() => newSlideshowFlow.subscribe((next) => (newSlideshow = next)));

  function openImmich(): void {
    immichSlideshows.open(serverOn ? SERVER_HOME : DEVICE_HOME);
  }
</script>

{#if route.screen === "start" || isSettingsSheet(route) || route.screen === FRAME_SCREEN}
  <StartRoute
    {store}
    {serverLibrary}
    serverMade={(listener) => immichSlideshows.onServerMade(listener)}
    chosenSongMarks={services.chosenSongMarks}
    setAside={importFlow.setAside}
    runningImports={importFlow.running}
    cutOffImports={services.cutOffImports}
    deviceLinks={{ forget: (id) => services.forgetDeviceLink(id) }}
    focusPass={services.focusPass}
    serverFocusPass={services.serverFocusPass}
    playStartAnimation={logoPlays}
    onError={reportError}
    onCreate={() => entry?.begin()}
    newSlideshow={{ ...newSlideshow, onDismissProblem: () => newSlideshowFlow.dismissProblem() }}
    now={() => services.now()}
    onOpen={(slideshowId) => navigator.open({ screen: "slideshow", slideshowId })}
    updateWaiting={pwaState.updateWaiting}
    onSettings={() => navigator.open({ screen: "settings" })}
    onOpenFile={(file) => inBackground(openFlow.open(file))}
    onDropPictures={(files) => inBackground(newSlideshowFlow.take(files))}
    {notice}
    {onDismissNotice}
    onReload={services.reload}
    {statusBar}
    {serverOn}
    onSetUpFrame={() => navigator.open({ screen: "frameSetup" })}
    onHideFrameCard={actions.hideFrameCard}
    {frameCardShown}
    whatsNew={route.screen === FRAME_SCREEN ? null : services.whatsNew}
    {demoSlideshow}
    publicInstall={services.demoSlideshow.config.publicInstall}
    toaster={services.toaster}
    newId={services.newId}
    {onSaveAsFile}
  />
  <NewSlideshowEntry
    bind:this={entry}
    flow={newSlideshowFlow}
    immich={immichBox(immichState)}
    onImmich={openImmich}
  />
  <FrameRoutes {route} {services} {navigator} />
  {#if isSettingsSheet(route)}
    <SettingsSheet
      state={settingsState}
      immich={immichState}
      build={services.build}
      whatsNew={services.whatsNew}
      updateWaiting={pwaState.updateWaiting}
      {workUnfinished}
      onUpdate={() => pwa.reload()}
      {onSaveAll}
      onCheckImmich={() => immich.availability.check().catch(reportError)}
      onReload={services.reload}
      onTheme={(theme) => settings.setTheme(theme)}
      onLanguage={(language) => settings.setLanguage(language)}
      {serverOn}
      screenShortEdge={services.screenShortEdge()}
      onPlaybackQuality={(quality) => settings.setPlaybackQuality(quality)}
      {frameCardShown}
      onSetUpFrame={() => navigator.open({ screen: "frameSetup" })}
      onFrameCardShown={(shown) => services.frameCardPreference.setShown(shown)}
      links={{
        shown: serverOn || serverState.kind === "offline",
        open: route.screen === LINKS_SCREEN,
        reachability: services.reachability,
        newSession: () => services.newLinkListSession(),
        toasts: listToasts,
        onOpen: () => navigator.open(LINKS_ROUTE),
        onBack: () => navigator.back(),
      }}
      onClose={() => navigator.backTo(START_ROUTE)}
    />
  {/if}
{:else if route.screen === "frameSetup"}
  <FrameRoutes {route} {services} {navigator} />
{/if}
