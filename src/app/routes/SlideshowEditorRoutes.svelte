<script lang="ts">
  import ChunkLoadFailed from "./ChunkLoadFailed.svelte";
  import RouteSkeleton from "./RouteSkeleton.svelte";
  import type { SlideshowEditorRoutesPorts } from "./slideshow-editor-routes-ports";

  /** A slideshow's picture editor, music editor or TV remote, each loaded when first opened. */
  let { ports }: { ports: SlideshowEditorRoutesPorts } = $props();

  // One derived per value: a new `ports` object reruns only what really changed.
  const {
    store,
    stored,
    details,
    moodSheet,
    showingTv,
    tvRemotes,
    editor,
    focus,
    focusPass,
    passPaused,
    analysisPass,
    editingPictureId,
    saving,
    onBack,
    onEdit,
    onPlayFrom,
    onError,
    log,
    readClipPeaks,
    musicAudio,
    songIntake,
    samplePreview,
    musicEditorDetails,
    chosenSongMarks,
    toaster,
  } = $derived(ports);
</script>

{#if editingPictureId !== null}
  {#await import("./PictureEditorRoute.svelte")}
    <RouteSkeleton variant="strip" />
  {:then { default: PictureEditorRoute }}
    <PictureEditorRoute
      {store}
      {stored}
      {focus}
      {focusPass}
      {passPaused}
      {analysisPass}
      {editor}
      pictureId={editingPictureId}
      {saving}
      {onBack}
      onOpen={onEdit}
      {onPlayFrom}
      {onError}
      {log}
      {readClipPeaks}
    />
  {:catch error}
    <ChunkLoadFailed {error} {onError} {onBack} />
  {/await}
{:else if showingTv}
  {#await import("./TvRemoteRoute.svelte")}
    <RouteSkeleton variant="strip" />
  {:then { default: TvRemoteRoute }}
    <TvRemoteRoute
      slideshowId={stored.id}
      title={stored.title}
      coverUrl={details.coverUrl}
      hasMusic={stored.songs.length > 0}
      {tvRemotes}
      {toaster}
      {onBack}
      {onError}
    />
  {:catch error}
    <ChunkLoadFailed {error} {onError} {onBack} />
  {/await}
{:else}
  {#await import("./MusicEditorRoute.svelte")}
    <RouteSkeleton variant="strip" />
  {:then { default: MusicEditorRoute }}
    <MusicEditorRoute
      {store}
      {stored}
      {moodSheet}
      {editor}
      {analysisPass}
      audio={musicAudio}
      {songIntake}
      {samplePreview}
      detailsStore={musicEditorDetails}
      {chosenSongMarks}
      {toaster}
      {saving}
      {onBack}
      {onError}
      {log}
    />
  {:catch error}
    <ChunkLoadFailed {error} {onError} {onBack} />
  {/await}
{/if}
