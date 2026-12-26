<script lang="ts">
  import Notice from "../components/Notice.svelte";
  import { getTranslator } from "../i18n/context";

  /** Says that a slideshow's own settings are not here (docs/dev/app/SETTINGS.md). */
  const { t } = getTranslator();
</script>

<section class="group" aria-labelledby="settings-slideshows">
  <div class="eyebrow" id="settings-slideshows">{t("settings.slideshows")}</div>
  <Notice tone="quiet" live={false}>{t("settings.perSlideshowHint")}</Notice>
</section>

<style>
  .group {
    display: grid;
    gap: 8px;
  }
</style>
