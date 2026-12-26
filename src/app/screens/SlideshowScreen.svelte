<script lang="ts">
  import "./slideshow/selection-clearance.css";
  import { flushSync, onMount } from "svelte";
  import { initialOf } from "../components/initial-of";
  import Header from "../components/Header.svelte";
  import PictureViewer from "../components/PictureViewer.svelte";
  import { viewerEntries } from "../components/picture-viewer-view";
  import { getTranslator } from "../i18n/context";
  import InfoPanel from "./slideshow/InfoPanel.svelte";
  import { slideshowFocusFailed } from "./slideshow/focus-menu-hint";
  import MoreMenu from "./slideshow/MoreMenu.svelte";
  import { pairAction } from "./slideshow/pair-action";
  import PicturesColumn from "./slideshow/PicturesColumn.svelte";
  import TvControl from "../tv-remote/TvControl.svelte";
  import { SlideshowTv } from "./slideshow/slideshow-tv.svelte";
  import SelectionBar from "./slideshow/SelectionBar.svelte";
  import SlideshowEditSheets from "./slideshow/SlideshowEditSheets.svelte";
  import SlideshowScreenOverlays from "./slideshow/SlideshowScreenOverlays.svelte";
  import { provideSlideshowEditCommands } from "./slideshow/slideshow-edit-commands";
  import { focusSheetOpener } from "./slideshow/sheet-openers";
  import {
    SET_ASIDE_SHEET,
    SlideshowSheets,
    type OpenSheet,
  } from "./slideshow/slideshow-sheets.svelte";
  import {
    endSelecting,
    NO_SELECTION,
    soleSelection,
    withoutRemoved,
  } from "./slideshow/strip-selection";
  import { browserScheduler } from "../../ui-kit/scheduler";
  import { animationFrames } from "../../player";
  import type { SlideshowScreenProps } from "./slideshow-screen-props";
  let {
    slideshow,
    onBack,
    onPlay,
    onPlayFrom,
    pulsePlay = false,
    onAddPictures,
    newPictureIds = new Set(),
    onRemove,
    onShiftGroup,
    onRemoveGroup,
    onShuffle,
    onSortByDate,
    onMoveGroup,
    onRename,
    onSplitPair,
    onRejoinPair,
    onEdit,
    loadPicture,
    onError,
    onEditMusic,
    moodBeats,
    moodPreviewPorts,
    editCommands,
    chapterEditor,
    previewPorts,
    reducedMotion,
    onDelete,
    exportState,
    onExport,
    onShareOpened,
    newVideoExport,
    newHtmlExport,
    mousePointer,
    saving,
    storage = null,
    serverRows = null,
    onStorageAction,
    fineSettingsFold,
    selection: storedSelection = $bindable(NO_SELECTION),
    holdScheduler = browserScheduler,
    frameScheduler = animationFrames,
    focus,
    focusSearch,
    focusPaused,
    onLookAgain,
    setAside,
    skipped,
    cutOff,
    importing,
  }: SlideshowScreenProps = $props();

  const { t } = getTranslator();
  // The route builds the commands once, for the screen's lifetime.
  // svelte-ignore state_referenced_locally
  provideSlideshowEditCommands(editCommands);

  let viewing = $state<string | null>(null);
  const order = $derived(slideshow.pictures.map((picture) => picture.id));
  const viewerEntryList = $derived(viewerEntries(slideshow.pictures, []));
  const viewerUrls = $derived(
    new Map(slideshow.pictures.map((picture) => [picture.id, picture.thumbnailUrl])),
  );
  // A removed picture leaves no selection, whatever removed it.
  const selection = $derived(withoutRemoved(storedSelection, order));
  const showBar = $derived(selection.ids.size > 0 || selection.several);
  // The route builds the rows once, for the screen's lifetime.
  const tv = initialOf(() => new SlideshowTv(serverRows));
  onMount(() => tv.watch());

  function openTv(fromShare: boolean): void {
    if (fromShare) sheets.handOff();
    tv.open(fromShare);
  }

  /** Refuses removing every picture (toast); else ids leave the selection before the prop does. */
  function removeGroup(pictureIds: readonly string[]): void {
    onRemoveGroup(pictureIds);
    if (pictureIds.length < order.length) {
      const removed = new Set(pictureIds);
      storedSelection = withoutRemoved(
        selection,
        order.filter((id) => !removed.has(id)),
      );
    }
  }
  /** Inserts an added chapter before the picture (TRIP_CHAPTERS.md), then opens its sheet. */
  function insertAndOpenChapter(pictureId: string): void {
    chapterEditor?.insertChapter(pictureId);
    sheets.open({ kind: "chapter", anchorPictureId: pictureId });
  }
  let moreMenu = $state<MoreMenu>();
  let infoPanel = $state<InfoPanel>();
  let picturesColumn = $state<PicturesColumn>();
  const sheets = new SlideshowSheets(focusOpener);

  function focusOpener(closed: OpenSheet): void {
    // The modal dialog must be gone first: until then the page behind it is inert.
    flushSync();
    focusSheetOpener(closed, { moreMenu, infoPanel, picturesColumn });
  }
</script>

<div
  class="screen slideshow-screen"
  class:selecting={showBar}
  data-testid="editing-screen"
  aria-busy={saving}
>
  <Header crumbs={[t("start.library"), slideshow.title]} {onBack}>
    {#snippet actions()}
      <MoreMenu
        bind:this={moreMenu}
        onDelete={() => sheets.open({ kind: "delete" })}
        {storage}
        pictureCount={slideshow.pictures.length}
        {onStorageAction}
        focusFailed={slideshowFocusFailed(focus, slideshow.pictures, focusSearch, focusPaused)}
        onFocus={() => sheets.open({ kind: "focus" })}
      />
    {/snippet}
  </Header>
  <main class="content">
    <div class="detail">
      <PicturesColumn
        bind:this={picturesColumn}
        {slideshow}
        {onPlay}
        {pulsePlay}
        onTv={tv.session === null ? undefined : () => openTv(false)}
        tvRunning={tv.runningCode !== null}
        serverReachable={tv.serverReachable}
        {onAddPictures}
        {newPictureIds}
        bind:selection={() => selection, (next) => (storedSelection = next)}
        {mousePointer}
        {onEdit}
        onView={(pictureId) => (viewing = pictureId)}
        onRemoveGroup={removeGroup}
        {onShuffle}
        {onSortByDate}
        {onShiftGroup}
        {onMoveGroup}
        {onSplitPair}
        onOpenOpeningCard={() => sheets.open({ kind: "openingCard" })}
        onOpenClosingCard={() => sheets.open({ kind: "closingCard" })}
        onOpenChapter={(anchorPictureId) => sheets.open({ kind: "chapter", anchorPictureId })}
        {storage}
        {onStorageAction}
        {setAside}
        {skipped}
        {cutOff}
        {importing}
        onLookAtSetAside={() => sheets.open({ kind: SET_ASIDE_SHEET })}
        {holdScheduler}
        {frameScheduler}
      />
      <InfoPanel
        bind:this={infoPanel}
        {slideshow}
        {storage}
        {onRename}
        onShare={() => sheets.open({ kind: "share" })}
        {onEditMusic}
        onEditLook={() => sheets.open({ kind: "look" })}
        onEditMood={(atPictureLength) => sheets.open({ kind: "mood", atPictureLength })}
        moodStored={moodPreviewPorts.stored}
        {moodBeats}
        onEditPortraitPictures={() => sheets.open({ kind: "portraitPictures" })}
        {chapterEditor}
        {fineSettingsFold}
      />
    </div>
  </main>
  <!-- Inside the screen, so the container query narrows it with the layout. -->
  {#if showBar}
    <SelectionBar
      {selection}
      {order}
      {onShiftGroup}
      onRemoveGroup={removeGroup}
      {onEdit}
      onView={(pictureId) => (viewing = pictureId)}
      {onPlayFrom}
      onDone={() => (storedSelection = endSelecting())}
      onInsertChapter={insertAndOpenChapter}
      {onMoveGroup}
      pairAction={pairAction(slideshow.pictures, selection, onSplitPair, onRejoinPair)}
    />
  {/if}
</div>

{#if viewing !== null}
  <PictureViewer
    entries={viewerEntryList}
    pictureId={viewing}
    urls={viewerUrls}
    {loadPicture}
    {onError}
    onShow={(pictureId) => (viewing = pictureId)}
    {onPlayFrom}
    onRemove={slideshow.pictures.length > 1 ? onRemove : undefined}
    onClose={(pictureId) => {
      viewing = null;
      if (!selection.several && selection.ids.size === 1) {
        storedSelection = soleSelection(pictureId);
      }
    }}
  />
{/if}

<SlideshowEditSheets
  {sheets}
  {slideshow}
  {previewPorts}
  {reducedMotion}
  {moodPreviewPorts}
  {moodBeats}
  {chapterEditor}
/>

<SlideshowScreenOverlays
  {sheets}
  {slideshow}
  {storage}
  {focus}
  {focusSearch}
  {focusPaused}
  {onEdit}
  {onLookAgain}
  {setAside}
  linkSession={serverRows?.shareLink ?? null}
  {exportState}
  {onExport}
  {onShareOpened}
  {newVideoExport}
  {newHtmlExport}
  onShowOnTv={tv.session === null ? undefined : () => openTv(true)}
  runningTvCode={tv.runningCode}
  serverReachable={tv.serverReachable}
  {onDelete}
/>

{#if tv.session !== null}
  <TvControl
    session={tv.session}
    title={slideshow.title}
    onClosed={() => (tv.openedFromShare ? infoPanel?.focusShare() : picturesColumn?.focusTv())}
  />
{/if}

<style>
  .detail {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 300px;
    gap: 24px;
    align-items: start;
  }
  /* Below a desktop the info panel stacks under the preview; PicturesColumn unwraps to order it. */
  @container (max-width: 1024px) {
    .detail {
      grid-template-columns: 1fr;
      gap: 8px;
    }
  }
</style>
