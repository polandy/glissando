<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import Separated from "../components/Separated.svelte";
  import { SEPARATOR } from "../components/separator";
  import { getTranslator } from "../i18n/context";
  import type { BuildInfo } from "./build-info";

  /** The running build, and the way to the waiting one (docs/dev/app/SETTINGS.md). */
  let {
    build,
    updateWaiting,
    workUnfinished,
    onUpdate,
    onWhatsNew,
    whatsNewRow = $bindable(),
  }: {
    build: BuildInfo;
    updateWaiting: boolean;
    /** A reload would lose work, so the update says what to finish first instead. */
    workUnfinished: boolean;
    onUpdate: () => void;
    /** Opens the list of what is new; without it there is no row. */
    onWhatsNew?: (() => void) | undefined;
    whatsNewRow?: HTMLButtonElement | undefined;
  } = $props();

  const { t, formatDate } = getTranslator();
</script>

<section class="group" aria-labelledby="settings-version">
  <div class="eyebrow" id="settings-version">{t("settings.version")}</div>
  <div class="box" class:update={updateWaiting}>
    <div class="build">
      <div class="text">
        <b>{t("settings.versionName", { version: build.version })}</b>
        <span>
          {build.commit}<Separated text={SEPARATOR} /><span class="mono">
            {formatDate(build.commitDate)}
          </span>
        </span>
      </div>
      {#if updateWaiting && workUnfinished}
        <span class="held"><Separated text={t("pwa.status.updateHeld")} /></span>
      {:else if updateWaiting}
        <button class="btn primary small" type="button" onclick={onUpdate}>
          <Icon name="refresh" />{t("settings.update")}
        </button>
      {/if}
    </div>
    {#if onWhatsNew}
      <button class="row" type="button" bind:this={whatsNewRow} onclick={onWhatsNew}>
        <Icon name="star" /><b>{t("whatsNew.title")}</b><Icon name="chevronRight" />
      </button>
    {/if}
  </div>
</section>

<style>
  .group {
    display: grid;
    gap: 8px;
  }
  .box {
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius);
    overflow: hidden;
  }
  .build {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--gl-space-10);
    width: 100%;
    min-height: var(--gl-hit-min);
    padding: var(--gl-space-10) var(--gl-space-12);
    border: 0;
    border-top: 1px solid var(--gl-line);
    background: transparent;
    color: var(--gl-ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .row:hover {
    background: var(--gl-hover);
  }
  /* The box clips a ring outside the row. */
  .row:focus-visible {
    outline-offset: -2px;
  }
  .row b {
    flex: 1;
  }
  .box.update {
    border-color: var(--gl-accent-line);
    background: var(--gl-accent-tint);
  }
  .text {
    flex: 1;
    min-width: 150px;
    display: grid;
    gap: 2px;
  }
  .held {
    flex-basis: 100%;
    color: var(--gl-ink);
  }
  b {
    font-weight: var(--gl-weight-semibold);
  }
  span {
    font-size: var(--gl-size-small);
    color: var(--gl-muted);
  }
</style>
