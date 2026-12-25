<script lang="ts">
  import { getTranslator } from "../i18n/context";
  import { longClipsText, refusalText, type VideoNotes } from "./video-notes";

  /** Within a notice: a line for each refused video, the first few by name, and one for long clips. */
  let { refused, longCount, maxVideoBytes }: VideoNotes = $props();

  const MAX_NAMED = 5;
  const translator = getTranslator();
  const rest = $derived(refused.length - MAX_NAMED);
</script>

{#each refused.slice(0, MAX_NAMED) as video, index (index)}
  <p>{refusalText(video, maxVideoBytes, translator)}</p>
{/each}
{#if rest > 0}
  <p>{translator.t("import.skippedMore", { count: rest })}</p>
{/if}
{#if longCount > 0}
  <p>{longClipsText(longCount, translator)}</p>
{/if}

<style>
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
</style>
