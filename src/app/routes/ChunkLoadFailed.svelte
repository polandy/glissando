<script lang="ts">
  import { onMount } from "svelte";

  /** Stands in for a lazily loaded screen whose chunk did not load: reports it, then steps back. */
  let {
    error,
    onError,
    onBack,
  }: { error: unknown; onError: (error: unknown) => void; onBack: () => void } = $props();

  onMount(() => {
    onError(error);
    onBack();
  });
</script>
