<script lang="ts">
  import { fade } from "svelte/transition";
  import { REDUCED_MOTION_QUERY } from "../../ui-kit/reduced-motion";
  import Icon from "../components/Icon.svelte";
  import Separated from "../components/Separated.svelte";
  import Separator from "../components/Separator.svelte";
  import SteadyLabel from "../components/SteadyLabel.svelte";
  import { SEPARATOR } from "../components/separator";
  import { getTranslator } from "../i18n/context";
  import { isExpired, LINK_END, LINK_OPENED, type DeviceLink } from "./device-link";

  /** One link: what it shows, since when and until when, "Turn off link" and "Copy link". */
  let {
    link,
    copied,
    canTurnOff,
    onCopy,
    onTurnOff,
  }: {
    link: DeviceLink;
    copied: boolean;
    /** False without the server; the button stays and the list's notice says why. */
    canTurnOff: boolean;
    /** Null where the browser has no clipboard. */
    onCopy: (() => void) | null;
    onTurnOff: () => void;
  } = $props();

  const { t, formatBytes, formatDate } = getTranslator();
  /** As long as `--gl-motion-base`. */
  const LEAVE_MS = 200;
  const expired = $derived(isExpired(link));
  let turnOffButton = $state<HTMLButtonElement>();

  export function focusTurnOff(): void {
    turnOffButton?.focus();
  }

  const leaving = () => ({
    duration: window.matchMedia(REDUCED_MOTION_QUERY).matches ? 0 : LEAVE_MS,
  });

  const openedLine = $derived.by(() => {
    const { opened } = link;
    switch (opened.kind) {
      case LINK_OPENED.on:
        return t("links.openedOn", { date: formatDate(opened.day) });
      case LINK_OPENED.never:
        return t("links.neverOpened");
      case LINK_OPENED.notSince:
        return t("links.notOpenedSince", { date: formatDate(opened.since) });
    }
  });
  const endLine = $derived.by(() => {
    const { end } = link;
    switch (end.kind) {
      case LINK_END.none:
        return t("share.worksUntilOff");
      case LINK_END.ahead:
        return t("share.worksUntil", { date: formatDate(end.at) });
      case LINK_END.past:
        return t("links.expiredOn", {
          date: formatDate(end.at),
          removed: formatDate(end.removedAt),
        });
    }
  });
</script>

<li out:fade={leaving()}>
  <div class="top">
    <span class="thumb">
      {#if link.thumbnailUrl !== null}
        <img src={link.thumbnailUrl} alt="" loading="lazy" decoding="async" />
      {/if}
    </span>
    <div class="name">
      <h3>{link.title}</h3>
      <span class="sub">
        <Separated
          text={[
            t("units.pictures", { count: link.pictureCount }),
            formatBytes(link.pictureBytes),
          ].join(SEPARATOR)}
        />
      </span>
    </div>
    <span class="badge" class:on={!expired}>{expired ? t("links.expired") : t("share.on")}</span>
  </div>
  <div class="facts">
    <p>
      {t("links.madeOn", { date: formatDate(link.madeAt) })}{#if link.fromThisDevice}<Separator
        /><span class="here">{t("links.fromThisDevice")}</span>{/if}
    </p>
    <p>{openedLine}</p>
    <p>{endLine}</p>
  </div>
  <div class="actions">
    <button
      class="btn ghost off"
      type="button"
      aria-label={t("links.turnOffNamed", { title: link.title })}
      aria-disabled={!canTurnOff}
      bind:this={turnOffButton}
      onclick={() => {
        if (canTurnOff) onTurnOff();
      }}
    >
      {t("share.turnOff")}
    </button>
    {#if onCopy !== null && !expired}
      <button
        class="btn copy"
        class:copied
        type="button"
        aria-label={t("links.copyNamed", { title: link.title })}
        onclick={onCopy}
      >
        <SteadyLabel changed={copied}>
          <Icon name="copy" />{t("links.copy")}
          {#snippet other()}<Icon name="check" />{t("share.copied")}{/snippet}
        </SteadyLabel>
      </button>
    {/if}
  </div>
</li>

<style>
  li {
    display: grid;
    gap: var(--gl-space-10);
    padding: var(--gl-space-12);
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius);
    background: var(--gl-surface);
  }
  .top {
    display: flex;
    align-items: center;
    gap: var(--gl-space-12);
    min-width: 0;
  }
  .thumb {
    flex: none;
    width: 44px;
    height: 44px;
    overflow: hidden;
    border-radius: var(--gl-radius-tile);
    background: var(--gl-hover);
  }
  .thumb img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .name {
    flex: 1;
    display: grid;
    gap: var(--gl-space-2);
    min-width: 0;
  }
  h3 {
    margin: 0;
    overflow: hidden;
    font-size: var(--gl-size-body);
    font-weight: var(--gl-weight-semibold);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
  .badge {
    flex: none;
    padding: 2px 8px;
    border-radius: var(--gl-radius-pill);
    background: var(--gl-hover);
    color: var(--gl-ink);
    font-size: var(--gl-size-caption);
    font-weight: var(--gl-weight-semibold);
    white-space: nowrap;
  }
  .badge.on {
    background: var(--gl-mint-tint);
  }
  .facts {
    display: grid;
    gap: 3px;
    color: var(--gl-muted);
    font-size: var(--gl-size-small);
    line-height: 1.45;
  }
  .facts p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .here {
    color: var(--gl-ink);
  }
  /* On the narrowest phones "Copy link" takes a line of its own, still at the far end. */
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--gl-space-8) var(--gl-space-10);
    min-height: 38px;
  }
  .actions .btn {
    /* Clear of the sticky head when the focus scrolls a row into view. */
    scroll-margin-block: 80px;
  }
  .off,
  .off:hover {
    color: var(--gl-danger-text);
  }
  /* The words, not the invisible box, line up with the lines above. */
  .off {
    margin-left: -15px;
  }
  .copy {
    min-width: 140px;
    margin-left: auto;
  }
  .copied {
    border-color: transparent;
    background: var(--gl-mint-tint);
  }
</style>
