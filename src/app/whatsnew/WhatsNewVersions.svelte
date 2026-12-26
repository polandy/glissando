<script lang="ts">
  import Separated from "../components/Separated.svelte";
  import { getTranslator } from "../i18n/context";
  import type { ShownVersion } from "./whats-new-to-show";
  import { placeLine, pointTitle } from "./whats-new-view";

  /** The full list's versions with every point; `running` and `isNew` give a version its badge. */
  let {
    versions,
    running,
    isNew = false,
  }: { versions: readonly ShownVersion[]; running: string; isNew?: boolean } = $props();

  const { t } = getTranslator();
</script>

{#each versions as { version, points } (version)}
  <section class="version">
    <div class="head">
      <h3>{t("settings.versionName", { version })}</h3>
      {#if isNew}
        <span class="badge accent">{t("whatsNew.new")}</span>
      {:else if version === running}
        <span class="badge">{t("whatsNew.thisVersion")}</span>
      {/if}
    </div>
    <ul>
      {#each points as point (point)}
        <li>
          <b>{pointTitle(point)}</b>
          <p>{point.sentence}</p>
          <small><Separated text={placeLine(point)} /></small>
        </li>
      {/each}
    </ul>
  </section>
{/each}

<style>
  .version {
    display: grid;
    gap: var(--gl-space-10);
  }
  .version + .version {
    padding-top: var(--gl-space-16);
    border-top: 1px solid var(--gl-line);
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--gl-space-4) var(--gl-space-8);
  }
  h3 {
    margin: 0;
    font-size: var(--gl-size-body);
    font-weight: var(--gl-weight-semibold);
  }
  .badge {
    padding: var(--gl-space-2) var(--gl-space-8);
    border-radius: var(--gl-radius-pill);
    background: var(--gl-hover);
    font-size: var(--gl-size-caption);
    font-weight: var(--gl-weight-semibold);
    white-space: nowrap;
  }
  .badge.accent {
    background: var(--gl-accent-tint);
  }
  ul {
    display: grid;
    gap: var(--gl-space-12);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    overflow-wrap: anywhere;
  }
  b {
    font-weight: var(--gl-weight-semibold);
    line-height: 1.3;
  }
  p {
    margin: var(--gl-space-2) 0 0;
    line-height: 1.45;
  }
  small {
    display: block;
    margin-top: var(--gl-space-2);
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
</style>
