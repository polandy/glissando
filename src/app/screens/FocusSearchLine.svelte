<script lang="ts">
  import type { SlideshowSearch } from "../../library/focus-pass";
  import ProgressAnnouncer from "../components/ProgressAnnouncer.svelte";
  import Separated from "../components/Separated.svelte";
  import { SEPARATOR } from "../components/separator";
  import { getTranslator } from "../i18n/context";

  /** On a library card: how far the background search for the slideshow's subjects is. */
  let { search }: { search: SlideshowSearch } = $props();

  const { t } = getTranslator();
  // Still pending pictures: a progress line. Done but some failed: that count, no bar. Else: nothing.
  const searching = $derived(search.done < search.total);
  const label = $derived(t(search.again ? "start.searchingAgain" : "start.searchingSubjects"));
  const progressLine = $derived(
    [label, t("start.searchProgress", { done: search.done, total: search.total })].join(SEPARATOR),
  );
</script>

{#if searching}
  <span class="search">
    <ProgressAnnouncer {label} fraction={search.done / search.total} />
    <span class="line">
      <Separated text={progressLine} />
    </span>
    <span
      class="hairline"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={search.total}
      aria-valuenow={search.done}
    >
      <i style:width="{(search.done / search.total) * 100}%"></i>
    </span>
  </span>
{:else if search.failed > 0}
  <span class="search">
    <span class="line">{t("start.focusFailed", { count: search.failed })}</span>
  </span>
{/if}

<style>
  .search {
    display: block;
  }
  .line {
    display: block;
    margin: 6px 0 7px;
    color: var(--gl-muted);
    font-size: var(--gl-size-small);
  }
  .hairline {
    display: block;
    height: 2px;
    overflow: hidden;
    border-radius: var(--gl-radius-pill);
    background: var(--gl-hover);
  }
  .hairline i {
    display: block;
    height: 100%;
    border-radius: var(--gl-radius-pill);
    background: var(--gl-mint);
    transition: width var(--gl-motion-slow) var(--gl-ease);
  }
  @media (prefers-reduced-motion: reduce) {
    .hairline i {
      transition: none;
    }
  }
</style>
