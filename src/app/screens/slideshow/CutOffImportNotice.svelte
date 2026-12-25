<script lang="ts">
  import Notice from "../../components/Notice.svelte";
  import { getTranslator } from "../../i18n/context";

  /** Above the strip of a slideshow whose import ended with its tab. */
  let {
    count,
    onChooseAgain,
    onLeave,
  }: {
    /** How many pictures did not make it in. */
    count: number;
    onChooseAgain: () => void;
    onLeave: () => void;
  } = $props();

  const { t } = getTranslator();
</script>

<Notice tone="warn">
  <b>{t("import.cutOffStrong", { count })}</b>{t("import.cutOffText")}
  {#snippet actions()}
    <button class="btn" type="button" onclick={onChooseAgain}>{t("import.chooseAgain")}</button>
    <button class="btn ghost" type="button" onclick={onLeave}>{t("import.leaveIt")}</button>
    <p>{t("import.cutOffHint")}</p>
  {/snippet}
</Notice>

<style>
  /* A line of its own below the buttons. */
  p {
    flex-basis: 100%;
    margin: 0;
    color: var(--gl-muted);
    font-size: var(--gl-size-small);
  }
</style>
