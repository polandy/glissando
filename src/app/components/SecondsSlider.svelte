<script lang="ts">
  import { tick } from "svelte";
  import {
    MAX_SECONDS_PER_PICTURE,
    MIN_SECONDS_PER_PICTURE,
    SECONDS_PER_PICTURE_STEP,
  } from "../../library/stored-slideshow";
  import { inBackground } from "../errors/background";
  import { getTranslator } from "../i18n/context";

  /** 2 to 15 s in half seconds: live while it moves, stored on release unless back where it began. */
  let {
    seconds,
    label,
    valueText,
    onDraft,
    onSeconds,
  }: {
    /** Where the thumb stands while nothing moves it. */
    seconds: number;
    label: string;
    /** The length in force, at the right of the label. */
    valueText: string;
    /** The step under the moving thumb; `null` while it stands on the step the drag began on. */
    onDraft: (seconds: number | null) => void;
    onSeconds: (seconds: number) => void;
  } = $props();

  const { t } = getTranslator();
  const PERCENT = 100;

  let input: HTMLInputElement;

  export function focus(): void {
    input.focus({ preventScroll: true });
  }

  let draft = $state<number | null>(null);
  /** The step the drag began on; `seconds` follows the draft while it moves. */
  let began: number | null = null;
  const share = $derived(
    ((draft ?? seconds) - MIN_SECONDS_PER_PICTURE) /
      (MAX_SECONDS_PER_PICTURE - MIN_SECONDS_PER_PICTURE),
  );

  function moved(moving: HTMLInputElement): void {
    const value = Number(moving.value);
    began ??= seconds;
    draft = value === began ? null : value;
    // Back on its start the drag is over; a browser may send no change for it.
    if (draft === null) began = null;
    onDraft(draft);
  }

  function released(moving: HTMLInputElement): void {
    const value = Number(moving.value);
    const start = began ?? seconds;
    began = null;
    draft = null;
    onDraft(null);
    if (value !== start) {
      onSeconds(value);
    }
    // The thumb follows `seconds`, which a release that stores nothing leaves unchanged.
    inBackground(tick().then(() => (moving.value = String(seconds))));
  }
</script>

<div class="slider">
  <div class="top">
    <span class="label">{label}</span>
    <span class="mono value">{valueText}</span>
  </div>
  <div class="range" style:--fill="{share * PERCENT}%">
    <input
      bind:this={input}
      type="range"
      min={MIN_SECONDS_PER_PICTURE}
      max={MAX_SECONDS_PER_PICTURE}
      step={SECONDS_PER_PICTURE_STEP}
      value={seconds}
      aria-label={label}
      aria-valuetext={valueText}
      oninput={(event) => moved(event.currentTarget)}
      onchange={(event) => released(event.currentTarget)}
    />
  </div>
  <div class="scale mono" aria-hidden="true">
    <span>{t("editor.lengthScale", { seconds: MIN_SECONDS_PER_PICTURE })}</span>
    <span>{t("editor.lengthScale", { seconds: MAX_SECONDS_PER_PICTURE })}</span>
  </div>
</div>

<style>
  .slider {
    --thumb: 18px;
    --track: var(--gl-space-6);
    display: grid;
    gap: var(--gl-space-2);
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: var(--gl-space-12);
  }
  .label {
    font-size: var(--gl-size-label);
    font-weight: var(--gl-weight-semibold);
  }
  .value {
    font-size: var(--gl-size-label);
    font-weight: var(--gl-weight-medium);
  }
  .range {
    position: relative;
    height: var(--gl-hit-min);
  }
  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    background: transparent;
    appearance: none;
    cursor: pointer;
    touch-action: pan-y;
  }
  input::-webkit-slider-runnable-track {
    height: var(--track);
    border-radius: var(--gl-radius-pill);
    background: linear-gradient(
      to right,
      var(--gl-accent) var(--fill),
      var(--gl-hover) var(--fill)
    );
  }
  input::-moz-range-track {
    height: var(--track);
    border-radius: var(--gl-radius-pill);
    background: linear-gradient(
      to right,
      var(--gl-accent) var(--fill),
      var(--gl-hover) var(--fill)
    );
  }
  input::-webkit-slider-thumb {
    appearance: none;
    width: var(--thumb);
    height: var(--thumb);
    margin-top: calc((var(--track) - var(--thumb)) / 2);
    border: 1px solid var(--gl-field-line);
    border-radius: 50%;
    background: var(--gl-surface);
  }
  input::-moz-range-thumb {
    box-sizing: border-box;
    width: var(--thumb);
    height: var(--thumb);
    border: 1px solid var(--gl-field-line);
    border-radius: 50%;
    background: var(--gl-surface);
  }
  .scale {
    display: flex;
    justify-content: space-between;
    color: var(--gl-muted);
    font-size: var(--gl-size-small);
  }
</style>
