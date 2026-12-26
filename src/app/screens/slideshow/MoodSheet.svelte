<script lang="ts">
  import type { SongBeats } from "../../../compose/playlist";
  import type { SongLoudness } from "../../../compose/song-loudness";
  import type { SlideshowTransition } from "../../../library/own-timing";
  import type { PictureLength } from "../../../library/picture-length";
  import { SLIDESHOW_MOODS, type SlideshowMood } from "../../../library/slideshow-mood";
  import type { SlideshowMotion } from "../../../library/slideshow-motion";
  import ResetButton from "../../components/ResetButton.svelte";
  import SectionHead from "../../components/SectionHead.svelte";
  import Sheet from "../../components/Sheet.svelte";
  import Switch from "../../components/Switch.svelte";
  import { hostToasts } from "../../components/toast-host";
  import { radioGroupKeys } from "../../components/radio-group-keys";
  import { getTranslator } from "../../i18n/context";
  import type { SlideshowDetails } from "../view-models";
  import EnergyStrip from "./EnergyStrip.svelte";
  import { energyStripGeometry } from "./energy-strip-geometry";
  import { moodEnergyPacing, moodEnergyStripData } from "./mood-energy-pacing";
  import { moodSentence } from "./mood-text";
  import type { MoodPreviewPorts } from "./mood-preview-ports";
  import MoodPictureLength from "./MoodPictureLength.svelte";
  import { shownLength } from "./mood-picture-length";
  import MoodPreview from "./MoodPreview.svelte";
  import MoodStyleFold from "./MoodStyleFold.svelte";
  import MoodTile from "./MoodTile.svelte";

  /** The sheet's three tiles, in the mockup's order: Calm, Lively, then Custom (`undefined`). */
  const MOOD_CHOICES: readonly (SlideshowMood | undefined)[] = [...SLIDESHOW_MOODS, undefined];
  /** A moving thumb's widest number, "12.5 s", for the sentence's reserved height. */
  const LONGEST_DRAFT_SECONDS = 12.5;

  /** The slideshow's mood (ADR-0045); a tap stores at once, "Back to Custom" offers undo. */
  let {
    slideshow,
    atPictureLength = false,
    previewPorts,
    moodBeats,
    onMood,
    onResetMood,
    onEnergyPacing,
    onTransition,
    onMotion,
    onResetStyle,
    onSeconds,
    onPictureLength,
    onRepeatMusic,
    onClose,
  }: {
    slideshow: SlideshowDetails;
    /** Opened for the picture length: that section is shown and its slider focused. */
    atPictureLength?: boolean;
    /** The live preview's data ports (`MoodPreview.svelte`); left out while it has no pictures. */
    previewPorts: MoodPreviewPorts;
    /** The pass-aware beats the preview composes and paces to (MOOD.md); feed the sentence. */
    moodBeats: SongBeats;
    onMood: (mood: SlideshowMood | undefined) => void;
    /** "Back to Custom"; offered while a mood is chosen. */
    onResetMood: () => void;
    /** The "Follow the music's energy" switch (ADR-0046): stores at once. */
    onEnergyPacing: (on: boolean) => void;
    /** A transition chip: stores at once, leaving a mood. */
    onTransition: (transition: SlideshowTransition) => void;
    /** A motion chip; `undefined` is automatic. */
    onMotion: (motion: SlideshowMotion | undefined) => void;
    /** "Back to automatic" for transition and motion. */
    onResetStyle: () => void;
    /** The picture-length slider's release on another step: own seconds, leaving a mood. */
    onSeconds: (seconds: number) => void;
    /** `undefined` fills the music; leaves a mood. */
    onPictureLength: (length: PictureLength | undefined) => void;
    /** "Repeat the music" beside the picture-length notice. */
    onRepeatMusic: () => void;
    /** "Done", the scrim, Esc. */
    onClose: () => void;
  } = $props();

  const translator = getTranslator();
  const { t } = translator;

  const hasPictures = $derived(previewPorts.stored.pictures.length > 0);

  // The preview loads the loudness anyway; the sentence and the strip reuse it.
  let loudness = $state.raw<SongLoudness | null>(null);
  const moodAnalysis = $derived(loudness === null ? null : { beats: moodBeats, loudness });

  const energyOn = $derived(previewPorts.stored.energyPacing === true);

  const stripGeometry = $derived(
    energyOn && moodAnalysis !== null
      ? energyStripGeometry(
          moodEnergyStripData(
            previewPorts.stored,
            slideshow.mood,
            moodAnalysis.beats,
            moodAnalysis.loudness,
          ),
        )
      : null,
  );

  /** The step under the moving picture-length thumb; `null` while nothing moves it. */
  let draft = $state<number | null>(null);

  function sentenceFor(
    shownMood: SlideshowMood | undefined,
    energy: boolean,
    draftSeconds: number | null = null,
  ): string {
    const { stored, mood } = shownLength(previewPorts.stored, shownMood, draftSeconds);
    const energyRange =
      energy && moodAnalysis !== null
        ? moodEnergyPacing(stored, mood, moodAnalysis.beats, moodAnalysis.loudness)
        : null;
    return moodSentence(translator, { stored, mood, beats: moodBeats, energyRange });
  }

  const sentence = $derived(sentenceFor(slideshow.mood, energyOn, draft));
  // Every wording this slideshow can get, laid unseen under the sentence to reserve its height.
  const wordings = $derived([
    ...MOOD_CHOICES.flatMap((mood) => [sentenceFor(mood, false), sentenceFor(mood, true)]),
    sentenceFor(undefined, false, LONGEST_DRAFT_SECONDS),
    sentenceFor(undefined, true, LONGEST_DRAFT_SECONDS),
  ]);

  const radios: HTMLButtonElement[] = $state([]);
  let pictureLength: MoodPictureLength;

  function focusChosenMood(): void {
    radios[MOOD_CHOICES.indexOf(slideshow.mood)]?.focus();
  }

  function focusOnOpen(): void {
    if (atPictureLength) pictureLength.reveal();
    else focusChosenMood();
  }

  function pick(choice: SlideshowMood | undefined): void {
    onMood(choice);
  }
</script>

<Sheet labelId="mood-title" onOpen={focusOnOpen} {onClose}>
  <SectionHead id="mood-title" title={t("mood.title")} own={false} />
  <div class="preview" class:bare={!hasPictures}>
    {#if hasPictures}
      <MoodPreview
        ports={previewPorts}
        mood={slideshow.mood}
        {moodBeats}
        onLoaded={(loaded) => (loudness = loaded.loudness)}
      >
        {#if stripGeometry !== null}
          <EnergyStrip geometry={stripGeometry} />
        {/if}
      </MoodPreview>
    {/if}
  </div>
  <div class="toast-host" class:bare={!hasPictures} use:hostToasts></div>
  <div class="tiles" role="radiogroup" aria-labelledby="mood-title" use:radioGroupKeys>
    {#each MOOD_CHOICES as choice, index (choice ?? "custom")}
      <MoodTile
        bind:radio={radios[index]}
        mood={choice}
        checked={choice === slideshow.mood}
        onPick={() => pick(choice)}
      />
    {/each}
  </div>
  <MoodPictureLength
    bind:this={pictureLength}
    stored={previewPorts.stored}
    mood={slideshow.mood}
    beats={moodBeats}
    {energyOn}
    durationSeconds={slideshow.durationSeconds}
    durationApproximate={slideshow.durationApproximate === true}
    bind:draft
    {onSeconds}
    {onPictureLength}
    {onRepeatMusic}
  />
  <div class="row switch-row">
    <div>
      <b>{t("mood.energySwitch")}</b>
      <small>{t("mood.energySwitchSubtitle")}</small>
    </div>
    <Switch
      checked={slideshow.energyPacing}
      label={t("mood.energySwitch")}
      onChange={onEnergyPacing}
    />
  </div>
  <div class="says">
    <p role="status">{sentence}</p>
    {#each wordings as wording, index (index)}
      <p class="reserve" aria-hidden="true">{wording}</p>
    {/each}
  </div>
  <MoodStyleFold {slideshow} {onTransition} {onMotion} onReset={onResetStyle} />
  <p class="keeps">{t("mood.keepsChosen")}</p>
  <footer>
    <ResetButton
      automatic={slideshow.mood === undefined}
      alreadyAutomatic={t("mood.alreadyCustom")}
      label={t("mood.backToCustom")}
      onReset={onResetMood}
    />
    <button class="btn primary" type="button" onclick={onClose}>{t("slideshow.done")}</button>
  </footer>
</Sheet>

<style>
  .preview.bare {
    display: none;
  }
  /* Zero-high, so a toast lies over the preview above it and moves nothing. */
  .toast-host {
    position: relative;
    z-index: 2;
    height: 0;
    margin-top: -14px;
  }
  .toast-host :global(.toast) {
    position: absolute;
    right: 8px;
    bottom: 8px;
    left: 8px;
    gap: 6px;
    max-width: none;
    padding: 6px 6px 6px 12px;
    font-size: var(--gl-size-meta);
  }
  .toast-host.bare :global(.toast) {
    top: 0;
    bottom: auto;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .switch-row small {
    display: block;
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
    font-weight: var(--gl-weight-regular);
  }
  .says {
    display: grid;
  }
  .says p {
    grid-area: 1 / 1;
    margin: 0;
  }
  .reserve {
    visibility: hidden;
  }
  .keeps {
    margin: 0;
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
</style>
