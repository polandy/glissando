<script lang="ts">
  import type { Snippet } from "svelte";
  import ExportIndicator from "../glissando-file/ExportIndicator.svelte";
  import { getExportStatus } from "../glissando-file/export-status";
  import { getFocusSearchStatus } from "../focus/focus-search-status";
  import { getTranslator } from "../i18n/context";
  import { getNavigator } from "../navigation/context";
  import { crumbLabel, crumbTarget, isCrumbLink, type Crumb } from "./crumbs";
  import FocusSearchIndicator from "./FocusSearchIndicator.svelte";
  import Icon from "./Icon.svelte";
  import LogoMark from "./LogoMark.svelte";

  let {
    crumbs,
    onBack,
    backDisabled = false,
    actions,
  }: {
    /** Breadcrumbs from the root; the last is the current place; none on the start screen. */
    crumbs: readonly Crumb[];
    /** Shows the back arrow; it should go back through history (see docs/dev/app/NAVIGATION.md). */
    onBack?: () => void;
    /** Greys the back arrow out while leaving would interrupt something under way. */
    backDisabled?: boolean;
    /** The screen's own buttons, at the right end of the bar. */
    actions?: Snippet | undefined;
  } = $props();

  const { t } = getTranslator();
  const navigator = getNavigator();
  const exportStatus = getExportStatus();
  const focusSearchStatus = getFocusSearchStatus();
  const exportRings = $derived(exportStatus?.running.length ?? 0);
  const rings = $derived(exportRings + (focusSearchStatus?.current ? 1 : 0));
</script>

<header class="bar" class:crowded={rings > 1} class:packed={rings > 2}>
  {#if onBack}
    <button
      class="icon-btn"
      type="button"
      title={t("common.back")}
      aria-label={t("common.back")}
      disabled={backDisabled}
      onclick={onBack}
    >
      <Icon name="back" />
    </button>
  {/if}
  <nav class="crumbs" aria-label={t("common.breadcrumb")}>
    {#if crumbs.length === 0}
      <span class="brand"><LogoMark /><span class="wordmark">{t("app.name")}</span></span>
    {/if}
    {#each crumbs as crumb, index (index)}
      {#if index < crumbs.length - 1}
        {#if isCrumbLink(crumbs, index)}
          <button
            class="crumb-link"
            type="button"
            onclick={() => navigator.backTo(crumbTarget(crumbs, index, navigator.route))}
          >
            {crumbLabel(crumb)}
          </button>
        {:else}
          <span class="earlier">{crumbLabel(crumb)}</span>
        {/if}
        <span class="separator" aria-hidden="true">/</span>
      {:else}
        <span class="here" aria-current="page">{crumbLabel(crumb)}</span>
      {/if}
    {/each}
  </nav>
  {#each exportStatus?.running ?? [] as progress, index (index)}
    <!-- One progress line under the bar: the first job's, so lines never stack. -->
    <ExportIndicator {progress} drawsLine={index === 0} />
  {/each}
  {#if focusSearchStatus?.current}
    <FocusSearchIndicator search={focusSearchStatus.current} besideExport={exportRings > 0} />
  {/if}
  {#if actions}
    <div class="actions">{@render actions()}</div>
  {/if}
</header>

<style>
  .bar {
    position: relative;
    flex: none;
    display: flex;
    align-items: center;
    gap: 12px;
    height: 56px;
    padding: 0 18px;
    border-bottom: 1px solid var(--gl-line);
    background: var(--gl-surface);
  }
  .crumbs {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: var(--gl-muted);
    font-weight: var(--gl-weight-medium);
  }
  .earlier {
    flex: none;
    white-space: nowrap;
  }
  .crumb-link {
    flex: none;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    white-space: nowrap;
    cursor: pointer;
    /* Always underlined, faintly: touch has no hover to reveal the link. */
    text-decoration: underline;
    text-decoration-color: var(--gl-muted);
    text-underline-offset: 3px;
  }
  .crumb-link:hover {
    color: var(--gl-ink);
    text-decoration-color: currentColor;
  }
  @media (pointer: coarse) {
    .crumb-link {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      position: relative;
    }
    /* A short label such as "Start" grows an invisible pad to a 44 px square. */
    .crumb-link::after {
      content: "";
      position: absolute;
      top: 50%;
      left: 50%;
      width: max(100%, var(--gl-hit-min));
      height: max(100%, var(--gl-hit-min));
      transform: translate(-50%, -50%);
    }
  }
  .separator {
    flex: none;
    color: var(--gl-muted);
  }
  .here {
    overflow: hidden;
    color: var(--gl-ink);
    font-weight: var(--gl-weight-semibold);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .brand {
    position: relative;
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--gl-ink);
    font-family: var(--gl-font-wordmark);
    font-weight: var(--gl-weight-wordmark);
    font-size: var(--gl-size-wordmark);
  }
  .actions {
    flex: none;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  @container (max-width: 720px) {
    .bar {
      padding: 0 12px;
    }
    .earlier,
    .crumb-link,
    .separator {
      display: none;
    }
    /* Each ring takes room from the wordmark; three or more leave none here. */
    .packed .wordmark {
      position: absolute;
      overflow: hidden;
      width: 1px;
      height: 1px;
      clip-path: inset(50%);
    }
  }
  /* Two rings leave none only on the narrowest phones. */
  @container (max-width: 359px) {
    .crowded .wordmark {
      position: absolute;
      overflow: hidden;
      width: 1px;
      height: 1px;
      clip-path: inset(50%);
    }
  }
</style>
