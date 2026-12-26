<script lang="ts">
  import type { ChosenSongMarks } from "../sample-music/chosen-song-marks";
  import { onDestroy, onMount, type Snippet } from "svelte";
  import type { FocusPass, FocusPassState } from "../../library/focus-pass";
  import type { LibraryStore } from "../../library/library-store";
  import { browserObjectUrls, ObjectUrls } from "../media/object-urls";
  import type { CutOffImports } from "../import/cut-off-imports";
  import type { RunningImports } from "../import/running-imports";
  import type { SetAsideHandover } from "../import/set-aside-handover";
  import type { WhatsNew } from "../whatsnew/whats-new.svelte";
  import type { OpenNotice } from "../glissando-file/open-flow";
  import StartScreen from "../screens/StartScreen.svelte";
  import type { ServerShelf, SlideshowSummary, StartCardActions } from "../screens/view-models";
  import type { NewSlideshowView } from "../screens/view-models";
  import type { ServerLibrary } from "../../server-library/server-library";
  import type { ServerLibraryState } from "../../server-library/server-library-availability";
  import { PictureMissingFromImmichError } from "../../server-library/server-slideshow-store";
  import { loadServerShelf } from "./server-shelf-loading";
  import StartLogo from "../start/StartLogo.svelte";
  import { titleForCaptureRange } from "../../compose";
  import { initialOf } from "../components/initial-of";
  import { getTranslator } from "../i18n/context";
  import { LibraryCardActions, type LibraryCardActionsPorts } from "./library-card-actions";
  import { START_ROUTE } from "../navigation/route";
  import { loadStartSlideshows } from "./route-loading";
  import RouteSkeleton from "./RouteSkeleton.svelte";
  import {
    isDemoSlideshowVisible,
    type DemoSlideshowFlow,
    type DemoSlideshowState,
  } from "../start/demo-slideshow-flow";
  import { inBackground } from "../errors/background";
  import { classifyLibraryDrop } from "../start/library-drop";
  import { INFO_TONE, type Toaster } from "../toast/toaster";

  let {
    store,
    serverLibrary,
    serverMade,
    focusPass,
    serverFocusPass,
    playStartAnimation,
    onError,
    onCreate,
    newSlideshow,
    now,
    onOpen,
    updateWaiting,
    onSettings,
    onOpenFile,
    onDropPictures,
    notice,
    onDismissNotice,
    onReload,
    statusBar,
    serverOn,
    onSetUpFrame,
    onHideFrameCard,
    frameCardShown,
    whatsNew = null,
    demoSlideshow,
    publicInstall,
    toaster,
    chosenSongMarks,
    setAside,
    runningImports,
    cutOffImports,
    deviceLinks,
    newId,
    onSaveAsFile,
  }: {
    store: LibraryStore;
    /** Its slideshows show in their own section while it is on or offline. */
    serverLibrary: Pick<ServerLibrary, "availability" | "store" | "memory">;
    /** Reloads the server shelf once a slideshow is made there from elsewhere. */
    serverMade: (listener: () => void) => () => void;
    /** Its progress per slideshow shows on the device cards. */
    focusPass: Pick<FocusPass, "state" | "subscribe">;
    /** Its progress per slideshow shows on the server cards (ADR-0041). */
    serverFocusPass: Pick<FocusPass, "state" | "subscribe">;
    playStartAnimation: boolean;
    onError: (error: unknown) => void;
    onCreate: () => void;
    newSlideshow?: NewSlideshowView | undefined;
    now: () => Date;
    onOpen: (slideshowId: string) => void;
    /** A new version waits to take over: the gear carries a dot. */
    updateWaiting: boolean;
    onSettings: () => void;
    onOpenFile: (file: File) => void;
    /** Files dropped onto the library that make a new slideshow. */
    onDropPictures: (files: File[]) => void;
    notice: OpenNotice | null;
    onDismissNotice: () => void;
    onReload: () => void;
    statusBar: Snippet;
    /** The picture frame card shows only while the server library is on (`docs/dev/app/FRAME.md`). */
    serverOn: boolean;
    onSetUpFrame: () => void;
    onHideFrameCard: () => void;
    frameCardShown: boolean;
    whatsNew?: WhatsNew | null;
    /** The "Load demo slideshow" button (docs/dev/app/INSTALLING_AND_OFFLINE.md). */
    demoSlideshow: Pick<DemoSlideshowFlow, "state" | "subscribe" | "start">;
    publicInstall: boolean;
    toaster: Toaster;
    chosenSongMarks: ChosenSongMarks;
    /** A deleted slideshow's pictures set aside are forgotten with it. */
    setAside: Pick<SetAsideHandover, "forget">;
    /** A new slideshow waits for a running import; deleting a slideshow ends its own. */
    runningImports: Pick<RunningImports, "busy" | "subscribe" | "forget">;
    /** Goes with a deleted slideshow. */
    cutOffImports: Pick<CutOffImports, "forget">;
    deviceLinks: LibraryCardActionsPorts["deviceLinks"];
    newId: () => string;
    /** Starts the save of a device slideshow as a `.glissando` file. */
    onSaveAsFile: (slideshowId: string) => void;
  } = $props();

  const translator = getTranslator();

  let slideshows = $state.raw<readonly SlideshowSummary[] | null>(null);
  let passState = $state.raw<FocusPassState>(initialOf(() => focusPass.state));
  let serverPassState = $state.raw<FocusPassState>(initialOf(() => serverFocusPass.state));
  // The store is fixed for the screen's lifetime.
  // svelte-ignore state_referenced_locally
  const covers = new ObjectUrls({
    ...browserObjectUrls,
    load: (id) => store.thumbnailBlob(id),
    onError,
  });

  let importing = $state(false);

  function dropped(files: File[]): void {
    const drop = classifyLibraryDrop(files);
    if (drop.open !== null) {
      onOpenFile(drop.open);
      return;
    }
    if (drop.leftOutGlissando) {
      toaster.show({ text: translator.t("start.dropMixed"), tone: INFO_TONE });
    }
    if (drop.pictures.length > 0 && !importing) onDropPictures([...drop.pictures]);
  }
  let server = $state.raw<ServerShelf | null>(null);

  /** Cards deleted while their undo toast shows; they stay stored until it leaves. */
  let hidden = $state.raw<ReadonlySet<string>>(new Set());
  const shown = $derived(slideshows?.filter((show) => !hidden.has(show.id)) ?? null);

  let demoState = $state.raw<DemoSlideshowState>(initialOf(() => demoSlideshow.state));
  const demoVisible = $derived(
    isDemoSlideshowVisible({
      publicInstall,
      libraryEmpty: (shown?.length ?? 0) === 0 && server === null,
    }),
  );

  /** Bumped by every availability change, so only the latest shelf load shows. */
  let shelfLoads = 0;
  // The server library is fixed for the screen's lifetime.
  const serverCovers = new ObjectUrls({
    ...browserObjectUrls,
    load: (id) => serverLibrary.store.thumbnailBlob(id),
    // A picture no longer in Immich leaves its cover cell out; the slideshow's screen tells.
    onError: (error) => {
      if (!(error instanceof PictureMissingFromImmichError)) onError(error);
    },
  });

  const left = new AbortController();

  function reload(): void {
    loadStartSlideshows(store, covers, left.signal).then((loaded) => {
      if (loaded !== null) slideshows = loaded;
    }, onError);
  }

  const cards = new LibraryCardActions({
    ...initialOf(() => ({
      store,
      toaster,
      chosenSongMarks,
      setAside,
      runningImports,
      cutOffImports,
      deviceLinks,
      newId,
      now,
      onError,
    })),
    automaticTitle: (slideshow) =>
      titleForCaptureRange(
        slideshow.pictures.map((picture) => picture.capturedAt),
        translator.language,
      ),
    copyTitle: (title) => translator.t("card.copyTitle", { title }),
    duplicatedText: (title) => translator.t("card.duplicated", { title }),
    deletedText: () => translator.t("slideshow.deleted"),
    undoLabel: () => translator.t("slideshow.undo"),
    startRoute: START_ROUTE,
    onChanged: reload,
  });
  const cardActions: StartCardActions = {
    onRename: (id, typed) => void cards.rename(id, typed).catch(onError),
    onDuplicate: (id) => void cards.duplicate(id).catch(onError),
    onSaveAsFile: (id) => onSaveAsFile(id),
    onDelete: (id) =>
      cards.remove(id, {
        hide: (hiding) => (hidden = new Set([...hidden, hiding])),
        restore: (restoring) => (hidden = new Set([...hidden].filter((id) => id !== restoring))),
      }),
  };

  onMount(() => {
    const stopFocus = focusPass.subscribe((next) => (passState = next));
    const stopImports = runningImports.subscribe(() => {
      const changed = importing !== runningImports.busy;
      importing = runningImports.busy;
      if (changed) reload();
    });
    const stopDemo = demoSlideshow.subscribe((next) => (demoState = next));
    const stopServerFocus = serverFocusPass.subscribe((next) => (serverPassState = next));
    reload();
    let shelfKind: ServerLibraryState["kind"] | null = null;
    const loadShelf = () => {
      const load = ++shelfLoads;
      if (shelfKind !== "on" && shelfKind !== "offline") {
        server = null;
        return;
      }
      loadServerShelf(shelfKind, serverLibrary, serverCovers, left.signal).then((loaded) => {
        if (loaded !== null && load === shelfLoads) server = loaded;
      }, onError);
    };
    const stopServer = serverLibrary.availability.subscribe(({ kind }) => {
      shelfKind = kind;
      loadShelf();
    });
    const stopServerMade = serverMade(loadShelf);
    return () => {
      stopFocus();
      stopImports();
      stopDemo();
      stopServerFocus();
      stopServer();
      stopServerMade();
    };
  });
  onDestroy(() => {
    left.abort();
    covers.dispose();
    serverCovers.dispose();
  });
</script>

{#snippet startLogo()}
  <StartLogo play={playStartAnimation} />
{/snippet}

{#if shown === null}
  <RouteSkeleton variant="start" />
{:else}
  <!-- The header carries the brand; the large logo greets an empty library and plays the
       first-launch animation even over a filled one. -->
  <StartScreen
    slideshows={shown}
    {cardActions}
    {server}
    focusSearches={passState.slideshows}
    serverFocusSearches={serverPassState.slideshows}
    {onCreate}
    {newSlideshow}
    createBlocked={importing}
    today={now().toISOString()}
    {onOpen}
    {updateWaiting}
    {onSettings}
    {onOpenFile}
    onDrop={dropped}
    onDropError={onError}
    {notice}
    {onDismissNotice}
    {onReload}
    {statusBar}
    {serverOn}
    {onSetUpFrame}
    {onHideFrameCard}
    {frameCardShown}
    {whatsNew}
    demo={{
      visible: demoVisible,
      state: demoState,
      onLoad: () => inBackground(demoSlideshow.start()),
    }}
    logo={shown.length === 0 || playStartAnimation ? startLogo : undefined}
  />
{/if}
