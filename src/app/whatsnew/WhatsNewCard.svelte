<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import Separated from "../components/Separated.svelte";
  import { SEPARATOR } from "../components/separator";
  import { getTranslator } from "../i18n/context";
  import type { BuildInfo } from "../settings/build-info";
  import { placeLine, pointTitle, type WhatsNewNotice } from "./whats-new-view";

  /** The quiet card above the library (docs/dev/app/WHATSNEW_SCREEN.md). */
  let {
    notice,
    build,
    today,
    onSeeAll,
    onClose,
  }: {
    notice: WhatsNewNotice;
    build: BuildInfo;
    /** ISO 8601 date-time of now, for the version's day. */
    today: string;
    onSeeAll: () => void;
    onClose: () => void;
  } = $props();

  const { t, formatShortDate } = getTranslator();
  const meta = $derived(
    [
      t("settings.versionName", { version: build.version }),
      notice.since === null
        ? formatShortDate(build.commitDate, today)
        : t("whatsNew.updates", { count: notice.updateCount }),
    ].join(SEPARATOR),
  );
</script>

<section class="news" aria-labelledby="whats-new">
  <span class="mark"><Icon name="star" /></span>
  <header>
    <h2 id="whats-new">
      {notice.since === null
        ? t("whatsNew.title")
        : t("whatsNew.titleSince", { version: notice.since })}
    </h2>
    <p><Separated text={meta} /></p>
  </header>
  <div class="versions">
    {#each notice.versions as { version, points } (version)}
      <div class="version">
        {#if notice.since !== null}
          <h3>{t("settings.versionName", { version })}</h3>
        {/if}
        <ul>
          {#each points as point (point)}
            <li>
              <b>{pointTitle(point)}</b>
              <small><Separated text={placeLine(point)} /></small>
            </li>
          {/each}
        </ul>
      </div>
    {/each}
  </div>
  <div class="actions">
    <button class="btn ghost small" type="button" onclick={onSeeAll}>
      {t("whatsNew.seeAll", { count: notice.pointCount })}
    </button>
    <button class="btn small" type="button" onclick={onClose}>{t("common.understood")}</button>
  </div>
</section>

<style>
  .news {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: "mark title actions" "versions versions versions";
    align-items: center;
    gap: var(--gl-space-12);
    padding: var(--gl-space-16);
    border-radius: var(--gl-radius-large);
    background: var(--gl-surface);
    box-shadow: var(--gl-shadow);
  }
  .mark {
    grid-area: mark;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: var(--gl-radius);
    background: color-mix(in srgb, var(--gl-accent) 16%, var(--gl-surface));
    color: var(--gl-accent-text);
  }
  header {
    grid-area: title;
    min-width: 0;
  }
  h2,
  h3 {
    margin: 0;
    font-weight: var(--gl-weight-semibold);
  }
  h2 {
    font-size: var(--gl-size-body);
  }
  h3 {
    font-size: var(--gl-size-small);
    color: var(--gl-muted);
  }
  header p,
  small {
    display: block;
    margin: var(--gl-space-2) 0 0;
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
  .actions {
    grid-area: actions;
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--gl-space-8);
  }
  .versions {
    grid-area: versions;
    display: grid;
    gap: var(--gl-space-12);
    padding-top: var(--gl-space-12);
    border-top: 1px solid var(--gl-line);
  }
  .version {
    display: grid;
    gap: var(--gl-space-6);
  }
  ul {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--gl-space-10) var(--gl-space-24);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    overflow-wrap: anywhere;
  }
  b {
    display: block;
    font-weight: var(--gl-weight-semibold);
    line-height: 1.3;
    text-wrap: balance;
  }
  @container (max-width: 720px) {
    .news {
      grid-template-columns: auto minmax(0, 1fr);
      grid-template-areas: "mark title" "versions versions" "actions actions";
    }
    ul {
      grid-template-columns: minmax(0, 1fr);
    }
    .actions .btn {
      height: 38px;
      padding: 0 15px;
      font-size: var(--gl-size-body);
    }
  }
</style>
