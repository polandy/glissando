<script lang="ts">
  import type { RunningSearch } from "../../library/running-search";
  import Header from "../components/Header.svelte";
  import type { Crumb } from "../components/crumbs";
  import { setFocusSearchStatus } from "../focus/focus-search-status";

  /** Renders the header under a running search, which only a root's context can give it. */
  let { crumbs, search }: { crumbs: readonly Crumb[]; search: RunningSearch } = $props();

  setFocusSearchStatus({
    get current() {
      return search;
    },
  });
</script>

<Header {crumbs} />
