<script lang="ts">
  import { onMount } from "svelte";
  import Icon from "../components/Icon.svelte";
  import { getTranslator } from "../i18n/context";

  /** The full list's header; with `onBack` the list took the place of another sheet's content. */
  let { labelId, onBack, onClose }: { labelId: string; onBack?: () => void; onClose: () => void } =
    $props();

  const { t } = getTranslator();
  let back = $state<HTMLButtonElement>();

  onMount(() => {
    back?.focus({ preventScroll: true });
    back?.closest("dialog[open]")?.scrollTo(0, 0);
  });
</script>

<header>
  {#if onBack}
    <button
      class="icon-btn back"
      type="button"
      title={t("common.back")}
      aria-label={t("common.back")}
      bind:this={back}
      onclick={onBack}
    >
      <Icon name="chevronLeft" />
    </button>
  {/if}
  <h2 id={labelId}>{t("whatsNew.title")}</h2>
  <button
    class="icon-btn"
    type="button"
    title={t("common.close")}
    aria-label={t("common.close")}
    onclick={onClose}
  >
    <Icon name="close" />
  </button>
</header>

<style>
  header {
    display: flex;
    align-items: center;
    gap: var(--gl-space-6);
  }
  .back {
    margin-left: calc(-1 * var(--gl-space-8));
  }
  h2 {
    flex: 1;
    margin: 0;
    font-family: var(--gl-font-display);
    font-weight: var(--gl-weight-title);
    font-size: var(--gl-size-panel-title);
    letter-spacing: var(--gl-tracking-title);
  }
</style>
