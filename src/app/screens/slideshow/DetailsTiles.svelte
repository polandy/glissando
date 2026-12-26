<script lang="ts">
  import { DEFAULT_SLIDESHOW_LOOK } from "../../../player";
  import { getTranslator } from "../../i18n/context";
  import type { SlideshowDetails } from "../view-models";
  import { lookSwatchColour } from "./look-swatch-colour";
  import { moodName, moodSubtitle } from "./mood-text";
  import { musicTileValue } from "./music-tile-summary";
  import { middleEllipsis } from "./middle-ellipsis";
  import PanelTile from "./PanelTile.svelte";

  /** The info panel's Music, Mood and Look tiles (ADR-0048): never folded. */
  let {
    slideshow,
    onEditMusic,
    onEditMood,
    onEditLook,
  }: {
    slideshow: SlideshowDetails;
    onEditMusic: () => void;
    onEditMood: () => void;
    onEditLook: () => void;
  } = $props();

  /** A file name longer than this loses its middle, so the tile never breaks inside a word. */
  const MUSIC_VALUE_MAX_CHARACTERS = 24;

  let moodTile: PanelTile;
  let lookTile: PanelTile;

  /** The Mood sheet closed: focus goes back to the tile it was opened from. */
  export function focusMood(): void {
    moodTile.focus();
  }

  /** The look sheet closed: focus goes back to the tile it was opened from. */
  export function focusLook(): void {
    lookTile.focus();
  }

  const translator = getTranslator();
  const { t } = translator;

  const music = $derived(musicTileValue(t, translator.formatDuration, slideshow));
  const musicValue = $derived(middleEllipsis(music.value, MUSIC_VALUE_MAX_CHARACTERS));
  const lookSummary = $derived(
    slideshow.look === DEFAULT_SLIDESHOW_LOOK ? t("slideshow.lookDefault") : "",
  );
  const lookSwatch = $derived(lookSwatchColour(slideshow.look));
</script>

<div class="tiles">
  <PanelTile
    name="music"
    icon="music"
    label={t("slideshow.music")}
    value={musicValue}
    summary={music.summary}
    keepsSummary={slideshow.songChosenForYou === true || slideshow.songComing === true}
    onclick={onEditMusic}
  />
  <PanelTile
    bind:this={moodTile}
    name="mood"
    icon="mood"
    label={t("slideshow.mood")}
    value={moodName(t, slideshow.mood)}
    summary={moodSubtitle(t, slideshow.mood)}
    keepsSummary
    onclick={onEditMood}
  />
  <PanelTile
    bind:this={lookTile}
    name="look"
    icon="look"
    label={t("slideshow.look")}
    value={t(`look.${slideshow.look}`)}
    summary={lookSummary}
    swatchColour={lookSwatch}
    onclick={onEditLook}
  />
</div>

<style>
  .tiles {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: stretch;
    gap: 8px;
  }
  /* A desktop panel is narrow: the tiles become rows (label left, value right). */
  @container (min-width: 1025px) {
    .tiles {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
