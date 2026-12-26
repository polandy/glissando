<script lang="ts">
  import { onMount } from "svelte";
  import { getTranslator } from "../i18n/context";
  import Icon from "./Icon.svelte";

  /** A sheet's title and Close; with `onBack` the content took the place of another sheet's. */
  let {
    labelId,
    title,
    sticky = false,
    onBack,
    onClose,
  }: {
    labelId: string;
    title: string;
    /** Stays in view while a long list scrolls. */
    sticky?: boolean;
    onBack?: () => void;
    onClose: () => void;
  } = $props();

  const { t } = getTranslator();
  let back = $state<HTMLButtonElement>();
  let heading = $state<HTMLHeadingElement>();

  export function focusTitle(): void {
    if (heading === undefined) return;
    // Focusable only now: a dialog that opens would else start on its title.
    heading.tabIndex = -1;
    heading.focus();
  }

  onMount(() => {
    back?.focus({ preventScroll: true });
    back?.closest("dialog[open]")?.scrollTo(0, 0);
  });
</script>

<header class:sticky>
  {#if onBack}
    <button
      class="icon-btn back"
      type="button"
      title={t("common.back")}
      aria-label={t("common.back")}
      bind:this={back}
      onclick={onBack}
    >
      <Icon name="chevronLeft" />
    </button>
  {/if}
  <h2 id={labelId} bind:this={heading}>{title}</h2>
  <button
    class="icon-btn"
    type="button"
    title={t("common.close")}
    aria-label={t("common.close")}
    onclick={onClose}
  >
    <Icon name="close" />
  </button>
</header>

<style>
  header {
    display: flex;
    align-items: center;
    gap: var(--gl-space-6);
  }
  /* Covers the sheet's own padding, so a row scrolls away under the head's edge. */
  .sticky {
    position: sticky;
    top: 0;
    z-index: var(--gl-layer-bar);
    margin: calc(-1 * var(--gl-sheet-padding)) calc(-1 * var(--gl-sheet-padding))
      calc(-1 * var(--gl-space-8));
    padding: var(--gl-sheet-padding) var(--gl-sheet-padding) var(--gl-space-8);
    background: var(--gl-surface);
  }
  .back {
    margin-left: calc(-1 * var(--gl-space-8));
  }
  h2 {
    flex: 1;
    margin: 0;
    font-family: var(--gl-font-display);
    font-weight: var(--gl-weight-title);
    font-size: var(--gl-size-panel-title);
    letter-spacing: var(--gl-tracking-title);
  }
</style>
