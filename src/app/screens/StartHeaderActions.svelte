<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import { getTranslator } from "../i18n/context";

  let {
    updateWaiting,
    showNew,
    onSettings,
    onCreate,
    createBlocked = false,
  }: {
    updateWaiting: boolean;
    showNew: boolean;
    onSettings: () => void;
    onCreate: () => void;
    /** The pictures of another slideshow still come in. */
    createBlocked?: boolean;
  } = $props();

  const { t } = getTranslator();
  const gearLabel = $derived(updateWaiting ? "settings.openUpdateReady" : "settings.open");
</script>

<!-- Left of the gear, so the gear stays put when it appears; an empty library has the large button in the hero instead. -->
{#if showNew}
  <button
    class="btn primary"
    type="button"
    aria-label={t("start.newSlideshow")}
    disabled={createBlocked}
    title={createBlocked ? t("import.oneAtATime") : undefined}
    onclick={onCreate}
  >
    <Icon name="plus" />
    <span class="full">{t("start.newSlideshow")}</span>
    <span class="short">{t("start.newShort")}</span>
  </button>
{/if}
<button
  class="icon-btn gear"
  type="button"
  title={t(gearLabel)}
  aria-label={t(gearLabel)}
  onclick={onSettings}
>
  <Icon name="gear" />
  {#if updateWaiting}<span class="badge"></span>{/if}
</button>

<style>
  .gear {
    position: relative;
  }
  .badge {
    position: absolute;
    top: 7px;
    right: 7px;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--gl-accent);
    box-shadow: 0 0 0 2px var(--gl-surface);
  }
  .short {
    display: none;
  }
  @container (max-width: 720px) {
    .full {
      display: none;
    }
    .short {
      display: inline;
    }
  }
</style>
