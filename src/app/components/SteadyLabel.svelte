<script lang="ts">
  import type { Snippet } from "svelte";

  /** Two texts in one place, sized for the larger, so changing between them moves nothing. */
  let {
    changed,
    children,
    other,
  }: {
    /** Shows `other` instead of the children. */
    changed: boolean;
    children: Snippet;
    other: Snippet;
  } = $props();
</script>

<span class="labels">
  <span class="label" class:hidden={changed}>{@render children()}</span>
  <span class="label" class:hidden={!changed}>{@render other()}</span>
</span>

<style>
  .labels {
    display: grid;
    justify-items: var(--gl-label-align, center);
  }
  .label {
    display: inline-flex;
    grid-area: 1 / 1;
    align-items: center;
    gap: var(--gl-space-8);
    min-width: 0;
  }
  .hidden {
    visibility: hidden;
  }
</style>
