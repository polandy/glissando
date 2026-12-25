<script lang="ts">
  import Meter from "../../components/Meter.svelte";
  import Notice from "../../components/Notice.svelte";
  import ProgressAnnouncer from "../../components/ProgressAnnouncer.svelte";
  import Separated from "../../components/Separated.svelte";
  import { getTranslator } from "../../i18n/context";
  import type { ImportOffer } from "./import-offer";

  /** Above the strip while the slideshow's pictures still come in (ADR-0069). */
  let { offer }: { offer: ImportOffer } = $props();

  const { t } = getTranslator();
  const share = $derived(
    offer.progress === null || offer.progress.count === 0
      ? 0
      : offer.progress.done / offer.progress.count,
  );
</script>

{#if offer.progress !== null}
  <Notice tone="mint" live={false}>
    <ProgressAnnouncer label={t("import.announceLabel")} fraction={share} />
    <div class="coming-in">
      <b><Separated text={t("import.bringingIn", { ...offer.progress })} /></b>
      <Meter {share} />
      <span>{t("import.bringingInText")}</span>
    </div>
    {#snippet actions()}
      <button class="btn" type="button" onclick={offer.onStop}>{t("import.stop")}</button>
    {/snippet}
  </Notice>
{:else if offer.storageFull !== null}
  <Notice tone="error" onDismiss={offer.onDismissStorageFull}>
    <b>{t("import.storageFull")}</b>{t("import.storageFullRest", { count: offer.storageFull })}
  </Notice>
{/if}

<style>
  .coming-in {
    display: grid;
    gap: 8px;
  }
</style>
