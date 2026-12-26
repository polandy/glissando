<script lang="ts">
  import { isSampleSongAlone, type ChosenSongMarks } from "../sample-music/chosen-song-marks";
  import { onDestroy } from "svelte";
  import type { MusicAnalysisPass } from "../../library/music-analysis-pass";
  import type { LibraryStore } from "../../library/library-store";
  import type { StoredSlideshow } from "../../library/stored-slideshow";
  import { PlaylistBeats } from "../beats/playlist-beats";
  import { PlaylistLoudness } from "../loudness/playlist-loudness";
  import type { SlideshowEditor } from "../editing/slideshow-editor";
  import type { MusicEditorAudio } from "../music-editor/music-editor-audio";
  import { finePeaksFromHops } from "../music-editor/hop-fine-peaks";
  import { ListenPreview, type ListenState } from "../music-editor/listen-preview";
  import { musicEditorView } from "../music-editor/music-editor-view";
  import type { SongsBeatsStatus, SongsLoudnessStatus } from "../music-editor/slideshow-times";
  import MusicEditorScreen from "../music-editor/MusicEditorScreen.svelte";
  import {
    SongIntake,
    type PendingSong,
    type SampleSongRow,
    type SongIntakeDevice,
  } from "../music-editor/song-intake";
  import type { MusicEditorDetailsStore } from "../music-editor/music-editor-details";
  import type { MoodSheetPorts } from "../screens/slideshow/mood-sheet-ports";
  import type { SamplePreview } from "../sample-music/sample-preview";
  import type { Toaster } from "../toast/toaster";
  import { inBackground } from "../errors/background";

  /** The music editor over the slideshow screen's editor: its edits are stored the same way. */
  let {
    store,
    stored,
    moodSheet,
    editor,
    analysisPass,
    audio,
    songIntake,
    samplePreview,
    detailsStore,
    chosenSongMarks,
    toaster,
    saving,
    onBack,
    onError,
    log,
  }: {
    store: Pick<LibraryStore, "musicBlob" | "musicBeats" | "musicLoudness">;
    stored: StoredSlideshow;
    /** The Mood sheet the picture length row opens, as on the slideshow's screen. */
    moodSheet: MoodSheetPorts;
    editor: SlideshowEditor;
    /** Puts the automatic changes on the music's beats, levels each song (ADR-0040, 0051). */
    analysisPass: Pick<MusicAnalysisPass, "subscribe" | "listenFor">;
    audio: MusicEditorAudio;
    /** Reads picked songs and stores their audio where the slideshow lives. */
    songIntake: SongIntakeDevice;
    /** `undefined` when the build turns sample music off (SAMPLE_MUSIC.md). */
    samplePreview?: SamplePreview | undefined;
    /** Whether the editor shows its details, kept on this device. */
    detailsStore: MusicEditorDetailsStore;
    chosenSongMarks: Pick<ChosenSongMarks, "has" | "remove">;
    toaster: Toaster;
    saving: boolean;
    onBack: () => void;
    onError: (error: unknown) => void;
    /** Logs beats that could not be read: the pictures share the music evenly meanwhile. */
    log: (error: unknown) => void;
  } = $props();

  let selectedSongId = $state<string | null>(null);
  let listening = $state.raw<ListenState | null>(null);
  let beats = $state.raw<SongsBeatsStatus>(new Map());
  let loudness = $state.raw<SongsLoudnessStatus>(new Map());
  let pending = $state.raw<readonly PendingSong[]>([]);
  let sampleRows = $state.raw<readonly SampleSongRow[]>([]);
  /** The song edited: the one selected, or the playlist's first. */
  const song = $derived(
    stored.songs.find((candidate) => candidate.id === selectedSongId) ?? stored.songs[0],
  );
  /** The selected song's loudness hops once measured; peaks are recomputed only when these change. */
  const selectedHops = $derived.by(() => {
    const status = song === undefined ? undefined : loudness.get(song.id);
    return status?.kind === "known" ? status.loudness.hopPeaks : null;
  });
  /** The waveform's fine peaks; null — drawn as reading — until the song's loudness is measured. */
  const peaks = $derived(selectedHops === null ? null : finePeaksFromHops(selectedHops));
  const songIds = $derived(stored.songs.map(({ id }) => id));
  let preview: ListenPreview | null = null;
  /** Set as a volume listen's song changes, so the new song picks it straight back up. */
  let resumeVolumeListen: { readonly original: boolean } | null = null;
  /** Mirrors `listening`'s "volume" case outside `$state` so effect cleanup reads it reliably. */
  let activeVolumeListen: { readonly original: boolean } | null = null;

  // The ports are fixed for the route's lifetime.
  // svelte-ignore state_referenced_locally
  const playlistBeats = new PlaylistBeats({ store, pass: analysisPass, log }, (status) => {
    beats = status;
  });
  // svelte-ignore state_referenced_locally
  const playlistLoudness = new PlaylistLoudness({ store, pass: analysisPass, log }, (status) => {
    loudness = status;
  });
  // svelte-ignore state_referenced_locally
  const intake = new SongIntake(
    { ...songIntake, editor, onError },
    (songs) => {
      pending = songs;
    },
    (rows) => {
      sampleRows = rows;
    },
  );

  $effect(() => {
    playlistBeats.follow(songIds).catch(onError);
  });
  $effect(() => {
    playlistLoudness.follow(songIds).catch(onError);
  });

  // The selected song's audio, freed on change; its pass runs first (the waveform waits for it).
  $effect(() => {
    const songId = song?.id;
    if (songId === undefined) return;
    const resume = resumeVolumeListen;
    resumeVolumeListen = null;
    const left = new AbortController();
    let musicUrl: string | null = null;
    analysisPass.listenFor(songId);
    store.musicBlob(songId).then((blob) => {
      if (left.signal.aborted) return;
      musicUrl = audio.createUrl(blob);
      preview = new ListenPreview(
        { clock: audio.clock, frames: audio.frames, music: audio.playback(musicUrl), onError },
        (state) => {
          listening = state;
          activeVolumeListen =
            state?.kind === "volume" ? { original: state.original ?? false } : null;
        },
      );
      if (resume !== null) {
        const plan = musicEditorView(stored, beats, songId, loudness).volumeListen;
        preview.replaceVolume(plan, resume.original);
      }
    }, onError);
    return () => {
      // Tapping another song while listening at volume keeps comparing it (music.volumeListenCompare).
      resumeVolumeListen = activeVolumeListen;
      left.abort();
      preview?.dispose();
      preview = null;
      listening = null;
      activeVolumeListen = null;
      if (musicUrl !== null) audio.revokeUrl(musicUrl);
    };
  });

  /** A first song on its way here gives way at once to one the user picks. */
  function musicPicked(): void {
    if (stored.songs.length === 0) chosenSongMarks.remove(stored.id);
  }

  onDestroy(() => {
    playlistBeats.dispose();
    playlistLoudness.dispose();
    intake.dispose();
  });
</script>

<MusicEditorScreen
  slideshow={stored}
  {moodSheet}
  songChosenForYou={isSampleSongAlone(stored) && chosenSongMarks.has(stored.id)}
  selectedSongId={song?.id ?? null}
  {beats}
  {loudness}
  {peaks}
  {listening}
  {pending}
  {sampleRows}
  {samplePreview}
  {detailsStore}
  {toaster}
  {onBack}
  {onError}
  onSelectSong={(songId) => (selectedSongId = songId)}
  onAddSongs={(files) => {
    musicPicked();
    inBackground(intake.add(files));
  }}
  onRemoveSong={(songId) => editor.removeSong(songId)}
  onMoveSong={(songId, toIndex) => editor.moveSong(songId, toIndex)}
  onDismissPending={(key) => intake.dismiss(key)}
  onRemoveSampleRow={(trackId) => intake.removeSampleTrack(trackId)}
  isSampleTrackAdded={(trackId) => intake.isSampleTrackAdded(trackId)}
  onAddSampleTrack={(track) => {
    musicPicked();
    return intake.addSampleTrack(track);
  }}
  onBetweenSongs={(between) => editor.setBetweenSongs(between)}
  onRepeatMusic={(repeatMusic) => editor.setRepeatMusic(repeatMusic)}
  onTrim={(trim) => song !== undefined && editor.setMusicTrim(song.id, trim)}
  onFadeIn={(fadeMs) => song !== undefined && editor.setMusicFadeIn(song.id, fadeMs)}
  onFadeOut={(fadeMs) => song !== undefined && editor.setMusicFadeOut(song.id, fadeMs)}
  onVolume={(volumeDb) => song !== undefined && editor.setMusicVolume(song.id, volumeDb)}
  onVolumeReset={() => song !== undefined && editor.setMusicVolume(song.id, undefined)}
  onPictureChanges={(changes) =>
    song !== undefined && editor.setMusicPictureChanges(song.id, changes)}
  onListen={(kind) =>
    song !== undefined && preview?.toggle(kind, musicEditorView(stored, beats, song.id).timing)}
  onListenVolume={() =>
    song !== undefined &&
    preview?.toggleVolume(musicEditorView(stored, beats, song.id, loudness).volumeListen)}
  onToggleOriginal={() => {
    if (listening?.kind === "volume") preview?.setOriginal(!(listening.original ?? false));
  }}
  onStopListening={() => preview?.stop()}
  {saving}
/>
