<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Crumb } from "../components/crumbs";
  import Header from "../components/Header.svelte";
  import { keepToastsClear } from "../components/toast-clearance";

  /** The screen of "Add media": the header, the body and the sticky bottom actions. */
  let {
    crumbs,
    onBack,
    backDisabled = false,
    children,
    actions,
  }: {
    crumbs: readonly Crumb[];
    onBack: () => void;
    /** See `Header`. */
    backDisabled?: boolean;
    children: Snippet;
    actions: Snippet;
  } = $props();
</script>

<div class="screen">
  <Header {crumbs} {onBack} {backDisabled} />
  <main class="content">
    {@render children()}
  </main>
  <div class="actions" use:keepToastsClear>{@render actions()}</div>
</div>

<style>
  .actions {
    position: sticky;
    bottom: 0;
    z-index: var(--gl-layer-bar);
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-end;
    align-items: center;
    padding: 12px 24px calc(12px + env(safe-area-inset-bottom));
    border-top: 1px solid var(--gl-line);
    background: var(--gl-surface);
  }
  @container (max-width: 720px) {
    .actions {
      padding-inline: 16px;
    }
    .actions :global(.btn.primary) {
      flex: 1;
    }
  }
</style>
