<script lang="ts">
  import type { Snippet } from "svelte";
  import { getTranslator } from "../i18n/context";
  import type { SongVolumeBadge } from "./playlist-view";

  /** The song list's own-volume badge: the own dB once measured, a pulse while measuring. */
  let { badge }: { badge: SongVolumeBadge } = $props();

  const { t, formatVolumeDb } = getTranslator();
</script>

{#snippet slot(content: Snippet)}
  <span class="slot" data-reserve={t("music.volumeMeasuring")}>{@render content()}</span>
{/snippet}

{#if badge.kind === "measuring"}
  {#snippet measuring()}
    <span class="badge measuring" data-testid="volume-badge">
      <span class="dot" aria-hidden="true"></span>{t("music.volumeMeasuring")}
    </span>
  {/snippet}
  {@render slot(measuring)}
{:else if badge.kind === "own"}
  {@const ownDb = badge.ownDb}
  {#snippet own()}
    <span class="badge own" data-testid="volume-badge">{formatVolumeDb(ownDb)}</span>
  {/snippet}
  {@render slot(own)}
{:else if badge.holdsPlace}
  {#snippet levelled()}
    <span class="badge" data-testid="volume-badge" aria-hidden="true"></span>
  {/snippet}
  {@render slot(levelled)}
{/if}

<style>
  /* As wide and tall as the measuring badge in every state, so the row never re-wraps. */
  .slot {
    --dot-size: 7px;
    --dot-gap: 5px;
    display: grid;
    justify-items: start;
    font-size: var(--gl-size-small);
    font-weight: var(--gl-weight-medium);
    white-space: nowrap;
  }
  .slot > *,
  .slot::after {
    grid-area: 1 / 1;
  }
  .slot::after {
    content: attr(data-reserve);
    visibility: hidden;
    padding: 0 8px;
    padding-left: calc(8px + var(--dot-size) + var(--dot-gap));
  }
  .badge {
    align-self: center;
    padding: 0 8px;
    border-radius: var(--gl-radius-pill);
  }
  .badge.own {
    background: color-mix(in srgb, var(--gl-accent) 24%, var(--gl-surface));
    color: var(--gl-ink);
  }
  .badge.measuring {
    display: flex;
    align-items: center;
    gap: var(--dot-gap);
    color: var(--gl-muted);
  }
  .badge .dot {
    width: var(--dot-size);
    height: var(--dot-size);
    border-radius: 50%;
    background: var(--gl-accent);
    animation: gl-pulse var(--gl-loop-pulse) ease-in-out infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .badge .dot {
      animation: none;
    }
  }
</style>
