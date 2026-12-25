<script lang="ts">
  import Notice from "../components/Notice.svelte";
  import { getTranslator } from "../i18n/context";
  import { NOTHING_READABLE, STORAGE_FULL, type NewSlideshowProblem } from "./new-slideshow-state";

  /** Why no slideshow was made from the chosen files. */
  let { problem, onDismiss }: { problem: NewSlideshowProblem; onDismiss: () => void } = $props();

  const { t } = getTranslator();
</script>

<Notice tone="error" {onDismiss}>
  {#if problem.kind === NOTHING_READABLE}
    {t("start.nothingReadable", { count: problem.count })}
  {:else if problem.kind === STORAGE_FULL}
    <b>{t("import.storageFull")}</b>
    {t("import.storageFullText")}
  {:else}
    {t("common.unexpectedError")}
  {/if}
</Notice>
