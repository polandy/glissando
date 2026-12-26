<script lang="ts">
  import { getTranslator } from "../i18n/context";
  import Icon from "./Icon.svelte";
  import Separated from "./Separated.svelte";

  /** The row that shows the picture length and leads to where it is set (MOOD.md). */
  let { value, onclick }: { value: string; onclick: () => void } = $props();

  const { t } = getTranslator();

  let button: HTMLButtonElement;

  export function focus(): void {
    button.focus();
  }
</script>

<button bind:this={button} type="button" class="row" {onclick}>
  <Icon name="clock" />
  <span class="text">
    <span class="label">{t("slideshow.pictureTimes")}</span>
    <span class="value"><Separated text={value} /></span>
  </span>
  <Icon name="chevronRight" />
</button>

<style>
  .row {
    display: flex;
    align-items: center;
    gap: var(--gl-space-12);
    width: 100%;
    min-height: var(--gl-hit-min);
    padding: var(--gl-space-8) var(--gl-space-12);
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius);
    background: var(--gl-raised);
    color: var(--gl-ink);
    font: inherit;
    line-height: var(--gl-space-20);
    text-align: left;
    cursor: pointer;
  }
  .row:hover {
    background: var(--gl-hover);
  }
  .text {
    display: grid;
    flex: 1;
    gap: var(--gl-space-2);
    min-width: 0;
  }
  .label {
    font-weight: var(--gl-weight-medium);
  }
  .value {
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
</style>
