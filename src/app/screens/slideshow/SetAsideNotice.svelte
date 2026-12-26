<script lang="ts">
  import Notice from "../../components/Notice.svelte";
  import { getTranslator } from "../../i18n/context";

  /** Above the strip of a just-created slideshow whose import set pictures aside. */
  let {
    count,
    onLook,
    onTakeAllIn,
    onForget,
  }: {
    count: number;
    onLook: () => void;
    onTakeAllIn: () => void;
    onForget: () => void;
  } = $props();

  const { t } = getTranslator();
  let look = $state<HTMLButtonElement>();

  export function focus(): void {
    look?.focus();
  }
</script>

<Notice tone="mint" live={false} onDismiss={onForget}>
  <b>{t("cull.asideStrong", { count })}</b>{t("cull.asideText", { count })}
  {#snippet actions()}
    <button class="btn" type="button" bind:this={look} onclick={onLook}>
      {t("cull.lookAtThem")}
    </button>
    <button class="btn ghost" type="button" onclick={onTakeAllIn}>{t("cull.takeAllIn")}</button>
  {/snippet}
</Notice>
