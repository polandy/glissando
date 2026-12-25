<script lang="ts">
  import Notice from "../components/Notice.svelte";
  import { getTranslator } from "../i18n/context";
  import { longClipsText, refusalText, type VideoNotes } from "./video-notes";

  /** Where the videos of a pick went wrong or need a word: each refusal and the long clips. */
  let { refused, longCount, maxVideoBytes }: VideoNotes = $props();

  const translator = getTranslator();
</script>

{#each refused as video (video.fileName)}
  <Notice tone="error">{refusalText(video, maxVideoBytes, translator)}</Notice>
{/each}
{#if longCount > 0}
  <Notice tone="warn">{longClipsText(longCount, translator)}</Notice>
{/if}
