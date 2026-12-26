<script lang="ts">
  import type { SongBeats } from "../../../compose/playlist";
  import type { StoredSlideshow } from "../../../library/stored-slideshow";
  import { MILLISECONDS_PER_SECOND } from "../../../player";
  import Icon from "../../components/Icon.svelte";
  import PictureLengthRow from "../../components/PictureLengthRow.svelte";
  import type { ChapterSettingsEditor } from "../../editing/chapter-settings-editor";
  import { getTranslator } from "../../i18n/context";
  import type { SlideshowDetails, SlideshowStorage } from "../view-models";
  import DetailsTiles from "./DetailsTiles.svelte";
  import type { FineSettingsFoldStore } from "./fine-settings-fold";
  import FineSettings from "./FineSettings.svelte";
  import { picturePace } from "./mood-text";
  import TitleEditor from "./TitleEditor.svelte";

  /** Beside the pictures: title, tiles, picture length row and "Fine settings" (ADR-0048). */
  let {
    slideshow,
    storage = null,
    onRename,
    onShare,
    onEditMusic,
    onEditLook,
    onEditMood,
    moodStored,
    moodBeats,
    onEditPortraitPictures,
    chapterEditor,
    fineSettingsFold,
  }: {
    slideshow: SlideshowDetails;
    /** Where the slideshow lives; null while the server library is off. */
    storage?: SlideshowStorage | null;
    onRename: (typed: string) => void;
    /** Opens the Share sheet. */
    onShare: () => void;
    onEditMusic: () => void;
    /** Opens the sheet of the slideshow's colour grade (ADR-0044). */
    onEditLook: () => void;
    /** Opens the Mood sheet, at its top or at its picture length. */
    onEditMood: (atPictureLength: boolean) => void;
    /** The stored record and the beats the picture length row reads, as the Mood sheet does. */
    moodStored: StoredSlideshow;
    moodBeats: SongBeats;
    /** Opens the sheet of the slideshow's portrait pictures setting. */
    onEditPortraitPictures: () => void;
    /** Stores the automatic-chapters switch of the Fine settings; null while unavailable. */
    chapterEditor: ChapterSettingsEditor | null;
    /** Whether the "Fine settings" fold is open, kept on this device (ADR-0048). */
    fineSettingsFold: FineSettingsFoldStore;
  } = $props();

  let shareButton = $state<HTMLButtonElement>();
  let tiles: DetailsTiles;
  let fineSettings: FineSettings;
  let pictureLengthRow: PictureLengthRow;

  /** The Share sheet closed: focus goes back to the button it was opened from. */
  export function focusShare(): void {
    shareButton?.focus();
  }

  /** The look sheet closed: focus goes back to the tile it was opened from. */
  export function focusLook(): void {
    tiles.focusLook();
  }

  /** The Mood sheet closed: focus goes back to the tile it was opened from. */
  export function focusMood(): void {
    tiles.focusMood();
  }

  /** The Mood sheet opened by the picture length row closed: focus goes back to the row. */
  export function focusPictureLength(): void {
    pictureLengthRow.focus();
  }

  /** The portrait pictures sheet closed: focus goes back to the row it was opened from. */
  export function focusPortraitPictures(): void {
    fineSettings.focusPortraitPictures();
  }

  const { t, formatDate, formatSeconds } = getTranslator();

  const pictureLength = $derived(
    t(slideshow.energyPacing ? "slideshow.pictureLengthAverage" : "slideshow.pictureLengthValue", {
      seconds: formatSeconds(
        picturePace(moodStored, slideshow.mood, moodBeats).perPictureMs / MILLISECONDS_PER_SECOND,
      ),
    }),
  );

  const dateRange = $derived.by(() => {
    const from = formatDate(slideshow.capturedFrom);
    const to = formatDate(slideshow.capturedTo);
    return from === to ? from : t("slideshow.dateRange", { from, to });
  });
</script>

<aside class="panel">
  <div class="head">
    <div class="identity">
      <div class="eyebrow">{t("slideshow.eyebrow")}</div>
      <TitleEditor title={slideshow.title} {onRename}>
        {#snippet actions()}
          <button bind:this={shareButton} class="btn small share" type="button" onclick={onShare}>
            <Icon name="share" />{t("share.button")}
          </button>
        {/snippet}
      </TitleEditor>
      <div class="muted range">
        <span class="mono">{dateRange}</span>
      </div>
    </div>
  </div>
  <DetailsTiles
    bind:this={tiles}
    {slideshow}
    {onEditMusic}
    onEditMood={() => onEditMood(false)}
    {onEditLook}
  />
  <PictureLengthRow
    bind:this={pictureLengthRow}
    value={pictureLength}
    onclick={() => onEditMood(true)}
  />
  <FineSettings
    bind:this={fineSettings}
    {slideshow}
    {fineSettingsFold}
    {storage}
    {onEditPortraitPictures}
    {chapterEditor}
  />
</aside>

<style>
  .panel {
    display: grid;
    gap: 16px;
    padding: 18px;
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius-large);
    background: var(--gl-surface);
  }
  .head {
    display: grid;
    gap: 16px;
  }
  .range {
    margin-top: 4px;
    font-size: var(--gl-size-meta);
  }
  .share {
    border-radius: var(--gl-radius-pill);
  }
  /* Stacked, the panel is a compact card: the title row, the chips, the fold row. */
  @container (max-width: 1024px) {
    .panel {
      gap: 6px;
      padding: 8px 12px 4px;
    }
    .eyebrow,
    .range {
      display: none;
    }
    .head {
      gap: 0;
    }
  }
</style>
