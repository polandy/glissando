<script lang="ts">
  /** A labelled range; it follows the thumb while held and tells its value once let go. */
  let {
    label,
    value,
    max,
    step,
    format,
    disabled = false,
    onChange,
  }: {
    label: string;
    value: number;
    /** The scale starts at 0. */
    max: number;
    step: number | "any";
    /** The value as shown beside the slider and read out. */
    format: (value: number) => string;
    disabled?: boolean;
    onChange: (value: number) => void;
  } = $props();

  const PERCENT = 100;
  /** The value under the thumb while it moves; null once told. */
  let held = $state<number | null>(null);
  const shown = $derived(held ?? value);
  const fill = $derived(max > 0 ? (shown / max) * PERCENT : 0);

  $effect(() => {
    if (disabled) held = null;
  });

  /** On both events: dragged back to its start no change comes, by keyboard no pointer goes up. */
  function letGo(): void {
    if (held === null) return;
    const value = held;
    held = null;
    onChange(value);
  }
</script>

<div class="slider" style:--fill="{fill}%">
  <input
    type="range"
    min="0"
    {max}
    {step}
    value={shown}
    {disabled}
    aria-label={label}
    aria-valuetext={format(shown)}
    oninput={(event) => (held = event.currentTarget.valueAsNumber)}
    onpointerup={letGo}
    onpointercancel={() => (held = null)}
    onchange={letGo}
  />
  <output class="mono" aria-hidden="true">{format(shown)}</output>
</div>

<style>
  .slider {
    --thumb: 18px;
    --track: 6px;
    display: flex;
    align-items: center;
    gap: var(--gl-space-12);
  }
  output {
    min-width: 5ch;
    color: var(--gl-muted);
    font-size: var(--gl-size-small);
    text-align: right;
  }
  input {
    flex: 1;
    min-width: 0;
    height: var(--gl-hit-min);
    margin: 0;
    background: transparent;
    appearance: none;
    cursor: pointer;
    touch-action: pan-y;
  }
  input:disabled {
    opacity: 0.45;
    cursor: default;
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
</style>
