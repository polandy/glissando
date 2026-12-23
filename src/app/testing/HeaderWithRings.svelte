<script lang="ts">
  import type { RunningSearch } from "../../library/running-search";
  import Header from "../components/Header.svelte";
  import { setFocusSearchStatus } from "../focus/focus-search-status";
  import type { ExportProgress } from "../glissando-file/export-job";
  import { setExportStatus } from "../glissando-file/export-status";
  import StartHeaderActions from "../screens/StartHeaderActions.svelte";

  /** The start screen's header under background work, which only a root's context can give it. */
  let { running, search }: { running: readonly ExportProgress[]; search: RunningSearch } = $props();

  setExportStatus({
    get running() {
      return running;
    },
  });
  setFocusSearchStatus({
    get current() {
      return search;
    },
  });
</script>

<Header crumbs={[]}>
  {#snippet actions()}
    <StartHeaderActions updateWaiting={false} showNew onSettings={() => {}} onCreate={() => {}} />
  {/snippet}
</Header>
