<script lang="ts">
  import { NEAREST } from "../../components/scroll-position";
  import { tick } from "svelte";
  import { MOOD_PROFILES } from "../../../compose/mood-settings";
  import {
    DEFAULT_SLIDESHOW_TRANSITION,
    SLIDESHOW_TRANSITIONS,
    type SlideshowTransition,
  } from "../../../library/own-timing";
  import { SLIDESHOW_MOTIONS, type SlideshowMotion } from "../../../library/slideshow-motion";
  import Icon from "../../components/Icon.svelte";
  import ResetButton from "../../components/ResetButton.svelte";
  import { radioGroupKeys } from "../../components/radio-group-keys";
  import { getTranslator } from "../../i18n/context";
  import type { SlideshowDetails } from "../view-models";
  import { motionName } from "./mood-text";
  import { ownTransitionNote } from "./own-transition-note";

  /** The transition and motion chips, under every mood; a tap stores at once (MOOD.md). */
  let {
    slideshow,
    onTransition,
    onMotion,
    onReset,
  }: {
    slideshow: SlideshowDetails;
    onTransition: (transition: SlideshowTransition) => void;
    /** `undefined`: automatic. */
    onMotion: (motion: SlideshowMotion | undefined) => void;
    /** "Back to automatic". */
    onReset: () => void;
  } = $props();

  const { t } = getTranslator();
  const MOTION_CHOICES = [undefined, ...SLIDESHOW_MOTIONS] as const;

  const profile = $derived(slideshow.mood === undefined ? null : MOOD_PROFILES[slideshow.mood]);
  const transition = $derived(profile?.transition ?? slideshow.transition);
  const motion = $derived(profile?.motion ?? slideshow.motion ?? undefined);
  const automatic = $derived(
    profile !== null ||
      (slideshow.transition === DEFAULT_SLIDESHOW_TRANSITION && slideshow.motion === null),
  );
  const ownNote = $derived(ownTransitionNote(t, slideshow.pictures));

  let open = $state(false);
  let fold: HTMLDivElement | null = null;

  async function toggle(): Promise<void> {
    open = !open;
    if (!open) {
      return;
    }
    await tick();
    // Under reduced motion there is no transition to wait for.
    const running = fold?.getAnimations() ?? [];
    await Promise.allSettled(running.map((animation) => animation.finished));
    // The sheet may have closed meanwhile, which unbinds the fold.
    fold?.scrollIntoView({ block: NEAREST });
  }
</script>

<div>
  <button
    class="toggle"
    type="button"
    aria-expanded={open}
    aria-controls="mood-style"
    onclick={toggle}
  >
    <span class="head">
      {t("mood.styleFold")}
      <small>{t(`effect.${transition}`)} · {motionName(t, motion)}</small>
    </span>
    <span class="chevron" class:open><Icon name="chevronRight" /></span>
  </button>
  <div bind:this={fold} class="fold" class:open id="mood-style">
    <div class="inner">
      <div class="group">
        <span id="mood-transitions" class="eyebrow">{t("slideshow.transitions")}</span>
        <div class="chips" role="radiogroup" aria-labelledby="mood-transitions" use:radioGroupKeys>
          {#each SLIDESHOW_TRANSITIONS as choice (choice)}
            <button
              class="chip"
              type="button"
              role="radio"
              aria-checked={choice === transition}
              tabindex={choice === transition ? 0 : -1}
              onclick={() => onTransition(choice)}
            >
              {t(`effect.${choice}`)}
            </button>
          {/each}
        </div>
        {#if ownNote !== null}
          <p class="note">{ownNote}</p>
        {/if}
      </div>
      <div class="group">
        <span id="mood-motion" class="eyebrow">{t("slideshow.kenBurns")}</span>
        <div class="chips" role="radiogroup" aria-labelledby="mood-motion" use:radioGroupKeys>
          {#each MOTION_CHOICES as choice (choice)}
            <button
              class="chip"
              type="button"
              role="radio"
              aria-checked={choice === motion}
              tabindex={choice === motion ? 0 : -1}
              onclick={() => onMotion(choice)}
            >
              {motionName(t, choice)}
            </button>
          {/each}
        </div>
      </div>
      <div>
        <ResetButton
          {automatic}
          alreadyAutomatic={profile === null
            ? t("mood.ownAlreadyAutomatic")
            : t("mood.ownSetByMood")}
          label={t("mood.ownReset")}
          {onReset}
        />
      </div>
    </div>
  </div>
</div>

<style>
  .toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: var(--gl-hit-min);
    padding: 0;
    border: 0;
    background: none;
    color: var(--gl-ink);
    font: inherit;
    font-weight: var(--gl-weight-semibold);
    text-align: left;
    cursor: pointer;
  }
  .head {
    min-width: 0;
  }
  .head small {
    display: block;
    overflow: hidden;
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
    font-weight: var(--gl-weight-regular);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .chevron {
    display: inline-flex;
    flex: none;
    color: var(--gl-muted);
    transform: rotate(90deg);
  }
  .chevron.open {
    transform: rotate(-90deg);
  }
  .fold {
    display: grid;
    grid-template-rows: 0fr;
    visibility: hidden;
    transition:
      grid-template-rows var(--gl-motion-base) var(--gl-ease),
      visibility var(--gl-motion-base);
  }
  .fold.open {
    grid-template-rows: 1fr;
    visibility: visible;
  }
  @media (prefers-reduced-motion: reduce) {
    .fold {
      transition: none;
    }
  }
  .inner {
    display: grid;
    gap: 14px;
    min-height: 0;
    overflow: hidden;
  }
  .fold.open .inner {
    padding-top: 8px;
  }
  .group {
    display: grid;
    gap: 8px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chip {
    padding: 6px 12px;
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius);
    background: transparent;
    color: var(--gl-ink);
    font: inherit;
    font-size: var(--gl-size-label);
    font-weight: var(--gl-weight-semibold);
    cursor: pointer;
  }
  .chip[aria-checked="true"] {
    border-color: var(--gl-accent);
    background: var(--gl-hover);
    box-shadow: inset 0 0 0 1px var(--gl-accent);
  }
  @media (pointer: coarse) {
    .chip {
      min-height: var(--gl-hit-min);
      min-width: var(--gl-hit-min);
    }
  }
  .note {
    margin: 0;
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
</style>
