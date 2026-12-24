<script lang="ts">
  import { onDestroy, onMount, type Snippet } from "svelte";
  import type { SongBeats } from "../../../compose/playlist";
  import type { SongLoudness } from "../../../compose/song-loudness";
  import type { PictureFocus } from "../../../library/picture-focus";
  import type { SlideshowMood } from "../../../library/slideshow-mood";
  import Icon from "../../components/Icon.svelte";
  import { bareFocus, NO_FOCUS_KNOWN } from "../../focus/pictures-focus";
  import { getTranslator } from "../../i18n/context";
  import { storedSongLoudness } from "../../loudness/music-loudness-composed";
  import { loadPlayerMusic } from "../../routes/route-loading";
  import {
    moodPreviewSlideshow,
    mutedPreviewSlideshow,
    PREVIEW_PICTURE_COUNT,
  } from "./mood-preview-slideshow";
  import type { MoodPreviewPorts } from "./mood-preview-ports";
  import MoodPreviewPlayer from "./MoodPreviewPlayer.svelte";

  /** Live Mood preview (MOOD.md); new `moodBeats` remounts the player; `onLoaded` gets loudness. */
  let {
    ports,
    mood,
    moodBeats,
    onLoaded,
    children,
  }: {
    ports: MoodPreviewPorts;
    mood: SlideshowMood | undefined;
    moodBeats: SongBeats;
    onLoaded?: (loaded: { loudness: SongLoudness }) => void;
    /** Lies over the preview's lower edge. */
    children?: Snippet;
  } = $props();

  const { t, language } = getTranslator();

  interface Loaded {
    readonly focus: ReadonlyMap<string, PictureFocus>;
    readonly loudness: SongLoudness;
    readonly musicUrls: ReadonlyMap<string, string>;
  }

  let loaded = $state.raw<Loaded | null>(null);
  let soundOn = $state(false);
  let musicUrls: ReadonlyMap<string, string> = new Map();
  const closed = new AbortController();

  onMount(() => {
    const previewPictureIds = ports.stored.pictures
      .slice(0, PREVIEW_PICTURE_COUNT)
      .map((picture) => picture.id);
    Promise.all([
      loadPlayerMusic(ports.store, ports.stored, ports.objectUrls.create, closed.signal),
      ports.store.pictureFocus(previewPictureIds).then(bareFocus, (error: unknown) => {
        ports.log(error);
        return NO_FOCUS_KNOWN.found;
      }),
      storedSongLoudness(ports.store, ports.stored, ports.log),
    ]).then(([music, focus, loudness]) => {
      if (music === null) {
        return;
      }
      if (closed.signal.aborted) {
        // The sheet closed after the URLs were made: `onDestroy` already ran, so revoke here.
        for (const url of music.urls.values()) {
          ports.objectUrls.revoke(url);
        }
        return;
      }
      musicUrls = music.urls;
      loaded = { focus, loudness, musicUrls: music.urls };
      onLoaded?.({ loudness });
    }, ports.log);
  });
  onDestroy(() => {
    closed.abort();
    for (const url of musicUrls.values()) {
      ports.objectUrls.revoke(url);
    }
  });

  const composed = $derived.by(() => {
    if (loaded === null) {
      return null;
    }
    const sources = {
      picture: (id: string) => id,
      video: (id: string) => id,
      music: (id: string) => {
        const url = loaded?.musicUrls.get(id);
        if (url === undefined) {
          throw new Error(`the mood preview plays song "${id}" but it was not loaded`);
        }
        return url;
      },
    };
    return moodPreviewSlideshow(
      ports.stored,
      mood,
      sources,
      loaded.focus,
      moodBeats,
      loaded.loudness,
      language,
    );
  });
  const previewSlideshow = $derived(
    composed === null ? null : soundOn ? composed : mutedPreviewSlideshow(composed),
  );
</script>

{#if previewSlideshow !== null}
  <div class="live">
    {#key previewSlideshow}
      <MoodPreviewPlayer
        slideshow={previewSlideshow}
        openPicture={(id) => ports.store.playbackPictureBlob(id)}
        readVideo={(id) => ports.store.videoBlob(id)}
        musicOutput={ports.musicOutput}
        decodeClipSound={ports.decodeClipSound}
        onError={ports.log}
      />
    {/key}
    <button
      class="sound"
      type="button"
      aria-pressed={soundOn}
      aria-label={t("mood.sound")}
      onclick={() => (soundOn = !soundOn)}
    >
      <Icon name={soundOn ? "volume" : "volumeOff"} />
    </button>
    {#if children}
      <div class="lower-edge">{@render children()}</div>
    {/if}
  </div>
{/if}

<style>
  .live {
    position: relative;
    aspect-ratio: 3 / 2;
    overflow: hidden;
    border-radius: var(--gl-radius-large);
    background: var(--gl-player-bg);
    color: var(--gl-player-text);
  }
  .lower-edge {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
  }
  .sound {
    position: absolute;
    top: 8px;
    right: 8px;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--gl-photo-badge);
    color: var(--gl-on-photo);
    cursor: pointer;
  }
</style>
