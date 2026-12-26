<script lang="ts">
  import Notice from "../components/Notice.svelte";
  import ProgressAnnouncer from "../components/ProgressAnnouncer.svelte";
  import { getTranslator } from "../i18n/context";
  import { DEVICE_COPY_STEP, type DeviceCopyState } from "./device-copy-session";
  import { sharePromise } from "./share-summary";

  /** The link sheet of a device slideshow until its copy is on the server (share_link/IN_THE_APP.md). */
  let {
    view,
    title,
    hasMusic,
    onMake,
    onCancel,
    onRetry,
    onVideoInstead,
    failedText,
  }: {
    view: Exclude<DeviceCopyState, { readonly kind: typeof DEVICE_COPY_STEP.link }>;
    title: string;
    hasMusic: boolean;
    onMake: () => void;
    /** Before a copy: back to the chooser; while copying: stops the upload. */
    onCancel: () => void;
    onRetry: () => void;
    onVideoInstead: () => void;
    /** The failed step's notice. */
    failedText: string;
  } = $props();

  const translator = getTranslator();
  const { t, formatBytes } = translator;
  const PERCENT = 100;
  const fraction = $derived(
    view.kind === DEVICE_COPY_STEP.copying && view.count > 0 ? view.done / view.count : 0,
  );
</script>

{#if view.kind === DEVICE_COPY_STEP.reading}
  <p class="hint">{t("share.loading")}</p>
{:else if view.kind === DEVICE_COPY_STEP.before}
  <p class="text">{sharePromise(translator, { title, hasMusic })}</p>
  <p class="text">
    {t("share.copyExplain", { size: formatBytes(view.sizeBytes) })}
    {#if view.clipCount > 0}{t("share.copyNoClips", { count: view.clipCount })}{/if}
  </p>
  <footer>
    <button class="btn ghost" type="button" onclick={onCancel}>{t("common.cancel")}</button>
    <button class="btn primary" type="button" onclick={onMake}>{t("share.makeLink")}</button>
  </footer>
{:else if view.kind === DEVICE_COPY_STEP.copying}
  {@const label = t("share.copying", { done: view.done, count: view.count })}
  <ProgressAnnouncer label={t("share.title")} {fraction} />
  <div
    class="meter"
    role="progressbar"
    aria-label={label}
    aria-valuemin="0"
    aria-valuemax={PERCENT}
    aria-valuenow={Math.round(fraction * PERCENT)}
  >
    <i style:width="{fraction * PERCENT}%"></i>
  </div>
  <p class="text">{label}</p>
  <p class="hint">{t("share.copyingText")}</p>
  <footer>
    <button class="btn" type="button" onclick={onCancel}>{t("common.cancel")}</button>
  </footer>
{:else}
  <Notice tone="error">
    {failedText}
    {#snippet actions()}
      <button class="btn" type="button" onclick={onRetry}>{t("server.tryAgain")}</button>
      <button class="btn" type="button" onclick={onVideoInstead}>{t("share.videoInstead")}</button>
    {/snippet}
  </Notice>
{/if}

<style>
  .text {
    margin: 0;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .hint {
    margin: 0;
    color: var(--gl-muted);
    font-size: var(--gl-size-small);
  }
  .meter {
    height: 8px;
    overflow: hidden;
    border-radius: var(--gl-radius-pill);
    background: var(--gl-hover);
  }
  .meter i {
    display: block;
    height: 100%;
    border-radius: var(--gl-radius-pill);
    background: var(--gl-mint);
  }
</style>
