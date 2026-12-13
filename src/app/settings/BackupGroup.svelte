<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import { getTranslator } from "../i18n/context";

  /** Settings' backup section: every slideshow on this device in one ZIP (`docs/dev/app/SETTINGS.md`). */
  let { onSaveAll }: { onSaveAll: () => void } = $props();

  const { t } = getTranslator();
</script>

<section class="group" aria-label={t("settings.backup")}>
  <div class="eyebrow">{t("settings.backup")}</div>
  <button class="row" type="button" onclick={onSaveAll}>
    <span class="grow">
      <b>{t("settings.saveAll")}</b>
      <small>{t("settings.saveAllHint")}</small>
    </span>
    <Icon name="download" />
  </button>
</section>

<style>
  .group {
    display: grid;
    gap: 8px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius);
    background: var(--gl-surface);
    color: var(--gl-ink);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }
  .row:hover {
    border-color: var(--gl-ink);
  }
  .grow {
    flex: 1;
    min-width: 0;
    display: grid;
  }
  small {
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
</style>
