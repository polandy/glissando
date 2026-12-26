<script lang="ts">
  import type { SongBeats } from "../../../compose/playlist";
  import { OWN_SECONDS_PICTURE_LENGTH, type PictureLength } from "../../../library/picture-length";
  import type { SlideshowMood } from "../../../library/slideshow-mood";
  import type { StoredSlideshow } from "../../../library/stored-slideshow";
  import { MILLISECONDS_PER_SECOND } from "../../../player";
  import { radioGroupKeys } from "../../components/radio-group-keys";
  import SecondsSlider from "../../components/SecondsSlider.svelte";
  import { getTranslator } from "../../i18n/context";
  import {
    FADES_OUT_NOTICE,
    FITTED_NOTICE,
    MUSIC_ENDS_EARLY_NOTICE,
    REPEATS_NOTICE,
    type PictureLengthNotice,
  } from "../../music-editor/picture-length-notice";
  import { moodPictureLength, shownLength } from "./mood-picture-length";

  /** The Mood sheet's picture length (MOOD.md): a slider under every mood, radios with music. */
  let {
    stored,
    mood,
    beats,
    energyOn,
    durationSeconds,
    durationApproximate,
    draft = $bindable(null),
    onSeconds,
    onPictureLength,
    onRepeatMusic,
  }: {
    stored: StoredSlideshow;
    mood: SlideshowMood | undefined;
    beats: SongBeats;
    energyOn: boolean;
    /** What the Play button shows. */
    durationSeconds: number;
    durationApproximate: boolean;
    /** The step under the moving thumb, shared with the sentence; `null` while nothing moves. */
    draft?: number | null;
    onSeconds: (seconds: number) => void;
    /** `undefined` fills the music. */
    onPictureLength: (length: PictureLength | undefined) => void;
    onRepeatMusic: () => void;
  } = $props();

  let section: HTMLElement;
  let slider: SecondsSlider;
  let marked = $state(false);

  /** Scrolls the section into view, focuses its slider and tints it for a moment. */
  export function reveal(): void {
    section.scrollIntoView();
    slider.focus();
    marked = true;
  }

  const { t, formatSeconds, formatTenthSeconds, formatDuration, formatTotalDuration } =
    getTranslator();
  const seconds = (ms: number) => ms / MILLISECONDS_PER_SECOND;
  const CHOICES = [OWN_SECONDS_PICTURE_LENGTH, undefined] as const;

  const length = $derived(moodPictureLength(shownLength(stored, mood, draft), beats));
  // Music is what there is to fill and what the notice is about.
  const hasMusic = $derived(length.notice !== null);
  const inForce = $derived(formatSeconds(seconds(length.inForceMs)));
  const whole = $derived(
    draft === null
      ? formatTotalDuration(durationSeconds, durationApproximate)
      : formatTotalDuration(seconds(length.slideshowMs), durationApproximate),
  );

  // The line's wording for each notice; the last is "ends with the music".
  function noticeText(notice: PictureLengthNotice): string {
    switch (notice.kind) {
      case MUSIC_ENDS_EARLY_NOTICE:
        return endsEarlyText(notice.overMs);
      case FITTED_NOTICE:
        return fittedText(notice.shareMs);
      case REPEATS_NOTICE:
        return t("mood.noticeRepeats");
      case FADES_OUT_NOTICE:
        return t("mood.noticeFades");
      default:
        return t("mood.noticeEnds");
    }
  }
  const endsEarlyText = (overMs: number) =>
    t("music.noticeMusicEndsEarly", { time: formatDuration(seconds(overMs)) });
  const fittedText = (shareMs: number) =>
    t("mood.noticeFitted", { seconds: formatTenthSeconds(seconds(shareMs)) });

  // The longest wordings the line can get, laid unseen under it to reserve its height.
  const reserved = $derived([
    fittedText(length.inForceMs),
    endsEarlyText(length.slideshowMs),
    t("mood.noticeRepeats"),
  ]);
  const offersRepeat = $derived(
    length.notice?.kind === FITTED_NOTICE || length.notice?.kind === MUSIC_ENDS_EARLY_NOTICE,
  );

  function choiceLabel(choice: PictureLength | undefined): string {
    return choice === undefined
      ? t("music.fillTheMusic")
      : t("music.aboutSecondsEach", { seconds: formatSeconds(length.chosenSeconds) });
  }
</script>

<section bind:this={section} class="length" class:marked aria-label={t("slideshow.pictureTimes")}>
  <SecondsSlider
    bind:this={slider}
    seconds={length.thumbSeconds}
    label={t("slideshow.pictureTimes")}
    valueText={t(energyOn ? "mood.lengthAverage" : "mood.lengthAbout", { seconds: inForce })}
    onDraft={(seconds) => (draft = seconds)}
    {onSeconds}
  />
  {#if hasMusic}
    <div
      class="choices"
      role="radiogroup"
      aria-label={t("slideshow.pictureTimes")}
      use:radioGroupKeys
    >
      {#each CHOICES as choice, index (index)}
        {@const checked = (choice !== undefined) === length.ownSeconds}
        <button
          type="button"
          role="radio"
          aria-checked={checked}
          tabindex={checked ? 0 : -1}
          onclick={() => onPictureLength(choice)}
        >
          {choiceLabel(choice)}
        </button>
      {/each}
    </div>
  {/if}
  <div class="row">
    <span>{t("mood.wholeSlideshow")}</span>
    <span class="mono">{whole}</span>
  </div>
  {#if length.notice !== null}
    <div class="notice">
      <div class="lines">
        <p>{noticeText(length.notice)}</p>
        {#each reserved as wording, index (index)}
          <p class="reserve" aria-hidden="true">{wording}</p>
        {/each}
      </div>
      <button type="button" class="link" class:unused={!offersRepeat} onclick={onRepeatMusic}>
        {t("music.repeatMusic")}
      </button>
    </div>
  {/if}
</section>

<style>
  .length {
    display: grid;
    scroll-margin: var(--gl-space-8);
    gap: var(--gl-space-8);
  }
  .marked {
    border-radius: var(--gl-radius-small);
    animation: tint-fades calc(var(--gl-motion-slow) * 5) var(--gl-ease);
  }
  @keyframes tint-fades {
    from {
      background: var(--gl-accent-tint);
      box-shadow: 0 0 0 var(--gl-space-8) var(--gl-accent-tint);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .marked {
      animation-timing-function: step-end;
    }
  }
  .choices {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: var(--gl-space-4);
    padding: var(--gl-space-4);
    border-radius: var(--gl-radius);
    background: var(--gl-hover);
  }
  .choices button {
    padding: var(--gl-space-6);
    border: 0;
    border-radius: var(--gl-radius-small);
    background: transparent;
    color: var(--gl-ink);
    font: inherit;
    font-size: var(--gl-size-label);
    font-weight: var(--gl-weight-semibold);
    cursor: pointer;
  }
  .choices button[aria-checked="true"] {
    background: var(--gl-surface);
    box-shadow: var(--gl-shadow);
  }
  .row {
    display: flex;
    justify-content: space-between;
    gap: var(--gl-space-12);
    font-size: var(--gl-size-label);
  }
  .notice {
    display: flex;
    align-items: flex-start;
    gap: var(--gl-space-12);
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
  .lines {
    display: grid;
    flex: 1;
  }
  .lines p {
    grid-area: 1 / 1;
    margin: 0;
  }
  .reserve {
    visibility: hidden;
  }
  .link {
    flex: none;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--gl-ink);
    font: inherit;
    font-weight: var(--gl-weight-semibold);
    text-decoration: underline;
    cursor: pointer;
  }
  .link.unused {
    visibility: hidden;
  }
  @media (pointer: coarse) {
    .choices button,
    .link {
      min-height: var(--gl-hit-min);
    }
  }
</style>
