<script lang="ts">
  import { initialOf } from "../components/initial-of";
  import { onDestroy, onMount, untrack } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { NO_SONG_BEATS } from "../../compose/playlist";
  import { getTranslator } from "../i18n/context";
  import { browserObjectUrls } from "../media/object-urls";
  import { ScreenMoodBeats } from "./screen-mood-beats.svelte";
  import { ScreenThumbnails } from "./screen-thumbnails.svelte";
  import SlideshowScreen from "../screens/SlideshowScreen.svelte";
  import { animationFrames, performanceClock } from "../../player";
  import { REDUCED_MOTION_QUERY } from "../../ui-kit/reduced-motion";
  import RouteSkeleton from "./RouteSkeleton.svelte";
  import PlayerLayer from "./PlayerLayer.svelte";
  import SlideshowEditorRoutes from "./SlideshowEditorRoutes.svelte";
  import ServerCopyConfirm from "./ServerCopyConfirm.svelte";
  import { deleteShownSlideshow } from "./slideshow-exits";
  import { inBackground } from "../errors/background";
  import { must } from "./must";
  import { MOUSE_POINTER_QUERY } from "../screens/slideshow/pointer";
  import {
    NO_SELECTION,
    soleSelection,
    type StripSelection,
  } from "../screens/slideshow/strip-selection";
  import { ScreenExports } from "./screen-exports.svelte";
  import { ScreenFocus } from "./screen-focus.svelte";
  import { ScreenSlideshow } from "./screen-slideshow.svelte";
  import { ScreenStorage } from "./screen-storage.svelte";
  import { slideshowRouteEditorActions } from "./slideshow-route-editor-actions";
  import { slideshowRoutePictureActions } from "./slideshow-route-picture-actions";
  import type { SlideshowRouteProps } from "./slideshow-route-props";
  let {
    store,
    home,
    serverOn,
    onKeepCopy,
    onSaveOnServer,
    serverSessions,
    focusPass,
    analysisPass,
    toaster,
    newId,
    now,
    random,
    slideshowId,
    exportProgress,
    onExport,
    videoExport,
    htmlExport,
    playing,
    playbackQuality,
    editingPictureId,
    editingMusic,
    showingTv,
    musicOutput,
    decodeClipSound,
    fineSettingsFold,
    chosenSongMarks,
    setAside,
    skippedFiles,
    runningImports,
    cutOffImports,
    deviceLinks,
    newSlideshowSongs,
    onBack,
    onPlay,
    onPlayFrom,
    pulsePlay = false,
    onAddPictures,
    addedPictureIds,
    onEdit,
    onEditMusic,
    onDeleted,
    onGone,
    onError,
    log,
    ...editorOnly
  }: SlideshowRouteProps = $props();
  const translator = getTranslator();
  /** The selection survives the picture editor: back there, the edited picture is selected. */
  let selection = $state<StripSelection>(NO_SELECTION);
  $effect(() => {
    if (editingPictureId !== null) selection = soleSelection(editingPictureId);
  });
  const mousePointer = new MediaQuery(MOUSE_POINTER_QUERY);
  const reducedMotion = new MediaQuery(REDUCED_MOTION_QUERY);
  // The store is fixed for the screen's lifetime.
  const thumbnails = new ScreenThumbnails(
    (id) => store.thumbnailBlob(id),
    (error) => screenSlideshow.setAside.thumbnailFailed(error),
  );
  const left = new AbortController();
  // The pass, the store and the export ports are fixed for the screen's lifetime.
  const screenFocus = initialOf(() => new ScreenFocus(focusPass, store, onError, left.signal));
  const focus = $derived(screenFocus.current);
  // The ports are fixed for the screen's lifetime.
  const screenSlideshow = initialOf(
    () =>
      new ScreenSlideshow({
        store,
        slideshowId,
        translator,
        thumbnails,
        focus: screenFocus,
        setAside,
        skippedFiles,
        runningImports,
        cutOffImports,
        newSlideshowSongs,
        focusPass,
        editorPorts: { chosenSongMarks, toaster, newId, now, random, onError, onGone },
        addedPictureIds,
        onBack,
        onError,
        left: left.signal,
      }),
  );
  const stored = $derived(screenSlideshow.stored);
  const editor = $derived(screenSlideshow.editor);
  const saving = $derived(screenSlideshow.saving);
  const exports = initialOf(
    () =>
      new ScreenExports({
        store,
        home,
        videoExport,
        htmlExport,
        translator,
        shown: () => stored,
        onError,
        left: left.signal,
      }),
  );
  const screenMoodBeats = initialOf(() => new ScreenMoodBeats(analysisPass, store, log));
  onMount(() => {
    const stops = [screenFocus.follow(), screenMoodBeats.follow()];
    screenSlideshow.load();
    return () => stops.forEach((stop) => stop());
  });
  onDestroy(() => {
    left.abort();
    screenSlideshow.dispose();
    thumbnails.dispose();
    screenStorage.dispose();
  });
  // The slideshow and where it lives are fixed for the screen's lifetime.
  const screenStorage = initialOf(
    () =>
      new ScreenStorage({
        home,
        slideshowId,
        sessions: serverSessions,
        thumbnails,
        editor: () => editor,
      }),
  );
  // The ids are handed over once, when the screen opens after adding.
  const newPictureIds: ReadonlySet<string> = initialOf(() => new Set(addedPictureIds));
  const pictureActions = slideshowRoutePictureActions(
    () => editor,
    (pictureIds) => runningImports.touched(slideshowId, pictureIds),
  );
  const editorActions = slideshowRouteEditorActions(() => editor);
  const details = $derived(
    stored === null
      ? null
      : {
          ...thumbnails.details(stored, translator.language, chosenSongMarks.has(stored.id)),
          songComing: screenSlideshow.songComing,
        },
  );
  const storage = $derived(stored === null ? null : screenStorage.of(stored, { serverOn, saving }));
  const moodPreviewPorts = $derived(
    stored === null
      ? null
      : { store, stored, objectUrls: browserObjectUrls, musicOutput, decodeClipSound, log },
  );
  screenMoodBeats.loadWithSongs(() => stored);
  const moodBeats = $derived(stored === null ? NO_SONG_BEATS : screenMoodBeats.beatsOf(stored));
  // Beats found and saved edits restamp the stored length; the card and button read it. A new
  // record would recompose the player, so it waits until the player is closed.
  $effect(() => {
    void moodBeats;
    if (playing === null && !saving) untrack(() => screenSlideshow.refreshDuration());
  });
</script>

{#if (editingPictureId !== null || editingMusic || showingTv) && stored !== null && details !== null && editor !== null}
  <SlideshowEditorRoutes
    ports={{
      ...editorOnly,
      store,
      stored,
      details,
      moodSheet: {
        slideshow: details,
        previewPorts: must(moodPreviewPorts, "the slideshow"),
        beats: moodBeats,
        commands: editorActions,
      },
      showingTv,
      tvRemotes: serverSessions.tvRemotes,
      editor,
      focus,
      focusPass,
      passPaused: screenFocus.passPaused,
      analysisPass,
      editingPictureId,
      saving,
      onBack,
      onEdit,
      onPlayFrom,
      onError,
      log,
      chosenSongMarks,
      toaster,
    }}
  />
{:else if details !== null}
  <SlideshowScreen
    bind:selection
    slideshow={details}
    {onBack}
    {onPlay}
    {onPlayFrom}
    {pulsePlay}
    onAddPictures={() => stored !== null && onAddPictures(stored)}
    {newPictureIds}
    {...pictureActions}
    editCommands={editorActions}
    {onEdit}
    loadPicture={(id) => store.playbackPictureBlob(id)}
    {onError}
    {onEditMusic}
    {moodBeats}
    moodPreviewPorts={must(moodPreviewPorts, "the slideshow")}
    chapterEditor={editor?.chapters ?? null}
    previewPorts={{ clock: performanceClock, frames: animationFrames }}
    reducedMotion={reducedMotion.current}
    onDelete={() =>
      deleteShownSlideshow(
        store,
        slideshowId,
        editor,
        chosenSongMarks,
        runningImports,
        setAside,
        cutOffImports,
        // In the background: a silent server keeps the copy for the start sweep, the screen goes.
        { forget: (id) => inBackground(deviceLinks.forget(id)) },
      ).then(onDeleted, onError)}
    exportState={exports.menuState(exportProgress, slideshowId)}
    {onExport}
    onShareOpened={exports.measure}
    newVideoExport={exports.newVideoExport}
    newHtmlExport={exports.newHtmlExport}
    mousePointer={mousePointer.current}
    {saving}
    {storage}
    serverRows={screenStorage.serverRows}
    onStorageAction={screenStorage.act}
    {fineSettingsFold}
    {focus}
    focusSearch={screenFocus.search(slideshowId)}
    focusPaused={screenFocus.passPaused}
    onLookAgain={(pictureIds) => focusPass.lookAgain(pictureIds)}
    setAside={screenSlideshow.setAside.offer(stored?.pictures ?? [])}
    skipped={screenSlideshow.skipped}
    importing={screenSlideshow.importing}
    cutOff={screenSlideshow.cutOff}
  />
{:else}
  <RouteSkeleton variant="strip" />
{/if}
{#if playing !== null && stored !== null}
  <!-- An open player keeps the pictures it opened with while an import adds more. -->
  {@const opened = untrack(() => stored)}
  <PlayerLayer
    {store}
    stored={opened}
    {musicOutput}
    {decodeClipSound}
    onClose={onBack}
    {log}
    {analysisPass}
    {home}
    {playbackQuality}
    startPicture={playing.pictureId}
    missing={thumbnails.missing}
    onPictureMissing={(id) => thumbnails.missing.add(id)}
  />
{/if}
{#if screenStorage.confirmingCopy !== null && stored !== null}
  <ServerCopyConfirm
    action={screenStorage.confirmingCopy}
    {stored}
    {store}
    {onKeepCopy}
    {onSaveOnServer}
    onClose={screenStorage.closeCopy}
    {onError}
  />
{/if}
