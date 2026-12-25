<script lang="ts">
  import Notice from "../../components/Notice.svelte";
  import { getTranslator } from "../../i18n/context";
  import type { SkippedGroup } from "../../import/skipped-files-handover";

  /** Above the strip of a just-created slideshow whose import could not take every file. */
  let {
    groups,
    pictureCount,
    onAcknowledge,
  }: {
    groups: readonly SkippedGroup[];
    /** How many pictures the slideshow holds. */
    pictureCount: number;
    onAcknowledge: () => void;
  } = $props();

  const MAX_NAMES = 5;
  const FILE_NAME_SEPARATOR = ", ";
  const { t } = getTranslator();

  function filesText(fileNames: readonly string[]): string {
    const named = fileNames.slice(0, MAX_NAMES).join(FILE_NAME_SEPARATOR);
    const rest = fileNames.length - MAX_NAMES;
    const files = rest > 0 ? `${named} ${t("import.skippedMore", { count: rest })}` : named;
    return t("import.skippedFiles", { files });
  }
</script>

<Notice tone="warn">
  {#each groups as { lead, fileNames } (lead)}
    <p>
      <b>{t(lead, { count: fileNames.length })}</b>
      {filesText(fileNames)}
    </p>
  {/each}
  {#if pictureCount > 0}
    <p>{t("import.skippedRest", { count: pictureCount })}</p>
  {/if}
  {#snippet actions()}
    <button class="btn" type="button" onclick={onAcknowledge}>{t("import.skippedOk")}</button>
  {/snippet}
</Notice>

<style>
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
</style>
