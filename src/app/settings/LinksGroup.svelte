<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import SteadyLabel from "../components/SteadyLabel.svelte";
  import { getTranslator } from "../i18n/context";
  import type { Reachability } from "../server-library/server-reachability";

  /** The way to the list of links to device slideshows (`docs/dev/share_link/LINK_LIST.md`). */
  let { reachability, onOpen }: { reachability: Reachability; onOpen: () => void } = $props();

  const { t } = getTranslator();
  let row = $state<HTMLButtonElement>();
  let reachable = $state(true);
  $effect(() => reachability.subscribe((next) => (reachable = next)));

  export function focus(): void {
    row?.focus();
  }
</script>

<section class="group" aria-label={t("links.title")}>
  <div class="eyebrow">{t("links.title")}</div>
  <button
    class="row"
    type="button"
    aria-disabled={!reachable}
    bind:this={row}
    onclick={() => {
      if (reachable) onOpen();
    }}
  >
    <span class="grow">
      <b>{t("links.entry")}</b>
      <small>
        <SteadyLabel changed={!reachable}>
          {t("links.entryHint")}
          {#snippet other()}{t("share.needsServer")}{/snippet}
        </SteadyLabel>
      </small>
    </span>
    <span class="go"><Icon name="chevronRight" /></span>
  </button>
</section>

<style>
  .group {
    display: grid;
    gap: var(--gl-space-8);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: var(--gl-hit-min);
    padding: 12px 14px;
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius);
    background: var(--gl-surface);
    color: var(--gl-ink);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  .row:hover {
    border-color: var(--gl-ink);
  }
  .row[aria-disabled="true"] {
    border-color: var(--gl-line);
    color: var(--gl-muted);
    cursor: default;
  }
  .row[aria-disabled="true"] b {
    opacity: 0.7;
  }
  .grow {
    --gl-label-align: start;
    flex: 1;
    min-width: 0;
    display: grid;
  }
  small {
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
  .go {
    display: flex;
    color: var(--gl-muted);
  }
</style>
