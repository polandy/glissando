<script lang="ts">
  import { flushSync, tick } from "svelte";
  import type { FrameScheduler } from "../../../player";
  import type { Scheduler } from "../../../ui-kit/scheduler";
  import type { SlideshowDetails, SlideshowStorage, StorageAction } from "../view-models";
  import CutOffImportNotice from "./CutOffImportNotice.svelte";
  import type { CutOffOffer } from "./cut-off-offer";
  import ImportBanner from "./ImportBanner.svelte";
  import type { ImportOffer } from "./import-offer";
  import MissingPicturesNotice from "./MissingPicturesNotice.svelte";
  import PictureStrip from "./PictureStrip.svelte";
  import PlayPreview from "./PlayPreview.svelte";
  import SetAsideNotice from "./SetAsideNotice.svelte";
  import type { SetAsideOffer } from "./set-aside-offer";
  import SkippedFilesNotice from "./SkippedFilesNotice.svelte";
  import type { SkippedOffer } from "./skipped-offer";
  import StripHead from "./StripHead.svelte";
  import { endSelecting, startSelecting, type StripSelection } from "./strip-selection";

  /** The slideshow screen's main column: the play preview, then the strip with its header. */
  let {
    slideshow,
    onPlay,
    pulsePlay,
    onTv,
    tvRunning,
    serverReachable,
    onAddPictures,
    newPictureIds,
    selection = $bindable(),
    mousePointer,
    onEdit,
    onView,
    onRemoveGroup,
    onShuffle,
    onSortByDate,
    onShiftGroup,
    onMoveGroup,
    onSplitPair,
    onOpenOpeningCard,
    onOpenClosingCard,
    onOpenChapter,
    storage,
    onStorageAction,
    setAside,
    skipped,
    importing,
    cutOff,
    onLookAtSetAside,
    holdScheduler,
    frameScheduler,
  }: {
    slideshow: SlideshowDetails;
    onPlay: () => void;
    pulsePlay: boolean;
    onTv: (() => void) | undefined;
    tvRunning: boolean;
    serverReachable: boolean;
    onAddPictures: () => void;
    newPictureIds: ReadonlySet<string>;
    selection: StripSelection;
    mousePointer: boolean;
    /** Opens the picture editor for a picture. */
    onEdit: (pictureId: string) => void;
    /** F on a focused tile: opens it in the full-screen viewer. */
    onView: (pictureId: string) => void;
    onRemoveGroup: (pictureIds: readonly string[]) => void;
    /** Puts the pictures in a new random order. */
    onShuffle: () => void;
    /** Puts every picture back in capture-date order. */
    onSortByDate: () => void;
    onShiftGroup: (pictureIds: readonly string[], offset: number) => void;
    onMoveGroup: (pictureIds: readonly string[], insertion: number) => void;
    /** The scissors on a portrait pair (ADR-0028). */
    onSplitPair: (pictureId: string) => void;
    /** Opens the title slide / closing slide sheet (TITLE_SLIDES.md). */
    onOpenOpeningCard: () => void;
    onOpenClosingCard: () => void;
    /** Opens the trip chapter's sheet (TRIP_CHAPTERS.md). */
    onOpenChapter: (anchorPictureId: string) => void;
    storage: SlideshowStorage | null;
    onStorageAction: (action: StorageAction) => void;
    setAside: SetAsideOffer | undefined;
    skipped: SkippedOffer | undefined;
    importing: ImportOffer | undefined;
    cutOff: CutOffOffer | undefined;
    /** Opens the sheet with the pictures set aside. */
    onLookAtSetAside: () => void;
    holdScheduler: Scheduler;
    frameScheduler: FrameScheduler;
  } = $props();

  let strip = $state<PictureStrip>();
  let preview = $state<PlayPreview>();
  let stripHead = $state<StripHead>();
  let setAsideNotice = $state<SetAsideNotice>();

  export function focusTv(): void {
    preview?.focusTv();
  }

  /** The notice, or the next control below its place once it is gone. */
  export function focusSetAside(): void {
    if (setAsideNotice) setAsideNotice.focus();
    else stripHead?.focusAdd();
  }

  /** A notice goes with its pressed button, so focus moves on. */
  function leaveNotice(leave: () => void): void {
    leave();
    flushSync();
    focusSetAside();
  }

  export function focusOpeningCard(): void {
    strip?.focusOpeningCard();
  }

  /** The tiles glide to their new places, so the new order shows. */
  async function glideThrough(reorder: () => void): Promise<void> {
    const glide = strip?.beginGlide();
    reorder();
    await tick();
    glide?.();
  }

  export function focusClosingCard(): void {
    strip?.focusClosingCard();
  }

  export function focusChapter(anchorPictureId: string): void {
    strip?.focusChapter(anchorPictureId);
  }
</script>

<div class="pictures">
  <PlayPreview
    bind:this={preview}
    coverUrl={slideshow.coverUrl}
    durationSeconds={slideshow.durationSeconds}
    durationApproximate={slideshow.durationApproximate || (importing?.progress ?? null) !== null}
    {onPlay}
    pulse={pulsePlay}
    {onTv}
    {tvRunning}
    {serverReachable}
  />

  {#if cutOff !== undefined}
    <CutOffImportNotice
      count={cutOff.count}
      onChooseAgain={onAddPictures}
      onLeave={() => leaveNotice(cutOff.onLeave)}
    />
  {/if}

  {#if skipped !== undefined}
    <SkippedFilesNotice
      groups={skipped.groups}
      videos={skipped.videos}
      pictureCount={slideshow.pictures.length}
      onAcknowledge={() => leaveNotice(skipped.onAcknowledge)}
    />
  {/if}

  {#if setAside !== undefined && setAside.count > 0}
    <SetAsideNotice
      bind:this={setAsideNotice}
      count={setAside.count}
      onLook={onLookAtSetAside}
      onTakeAllIn={() => leaveNotice(setAside.onTakeAllIn)}
      onForget={() => leaveNotice(setAside.onForget)}
    />
  {/if}

  {#if importing !== undefined}
    <ImportBanner
      offer={{
        ...importing,
        onStop: () => leaveNotice(importing.onStop),
        onDismissStorageFull: () => leaveNotice(importing.onDismissStorageFull),
      }}
    />
  {/if}

  <StripHead
    bind:this={stripHead}
    count={slideshow.pictures.length}
    ownOrder={slideshow.ownOrder}
    selecting={selection.several}
    onToggleSelect={() =>
      (selection = selection.several ? endSelecting() : startSelecting(selection))}
    onShuffle={() => glideThrough(onShuffle)}
    onSortByDate={() => glideThrough(onSortByDate)}
    onAdd={onAddPictures}
  />
  <PictureStrip
    bind:this={strip}
    pictures={slideshow.pictures}
    look={slideshow.look}
    {newPictureIds}
    {selection}
    {mousePointer}
    onSelectionChange={(next) => (selection = next)}
    onOpen={onEdit}
    {onView}
    {onRemoveGroup}
    {onShiftGroup}
    {onMoveGroup}
    {onSplitPair}
    openingCard={slideshow.openingCard}
    closingCard={slideshow.closingCard}
    {onOpenOpeningCard}
    {onOpenClosingCard}
    chapters={slideshow.chapters}
    {onOpenChapter}
    {holdScheduler}
    {frameScheduler}
  />
  {#if storage?.kind === "server" && storage.missingCount > 0}
    <MissingPicturesNotice
      count={storage.missingCount}
      onRemove={() => onStorageAction("removeMissing")}
    />
  {/if}
</div>

<style>
  .pictures {
    display: grid;
    gap: 20px;
  }
  /* Stacked: preview, settings card, strip, so Play and the first tiles fit one phone screen. */
  @container (max-width: 1024px) {
    .pictures {
      display: contents;
    }
    .pictures > :global(*) {
      order: 1;
    }
    .pictures > :global(.cover) {
      order: -1;
    }
  }
</style>
