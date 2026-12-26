<script lang="ts">
  import Icon from "../../components/Icon.svelte";
  import { getTranslator } from "../../i18n/context";

  /** The cover: "Play · running time" over the whole picture, "On TV" (or running) where offered. */
  let {
    coverUrl,
    durationSeconds,
    durationApproximate,
    onPlay,
    pulse = false,
    onTv,
    tvRunning = false,
    serverReachable = true,
  }: {
    coverUrl: string;
    durationSeconds: number;
    durationApproximate?: boolean | undefined;
    onPlay: () => void;
    pulse?: boolean;
    onTv?: (() => void) | undefined;
    /** This slideshow plays on a TV. */
    tvRunning?: boolean;
    /** False: "On TV" needs the server and waits for it. */
    serverReachable?: boolean;
  } = $props();

  const { t, formatTotalDuration } = getTranslator();

  let tvButton = $state<HTMLButtonElement>();
  const reasonId = $props.id();

  export function focusTv(): void {
    tvButton?.focus();
  }
</script>

<div class="cover">
  <img src={coverUrl} alt="" />
  <button class="preview" type="button" aria-label={t("slideshow.play")} onclick={onPlay}>
    <span class="pill play" class:pulse>
      <Icon name="play" />{t("slideshow.play")}
      <span class="mono">{` · ${formatTotalDuration(durationSeconds, durationApproximate)}`}</span>
    </span>
  </button>
  {#if onTv !== undefined}
    <button
      bind:this={tvButton}
      class="tv"
      type="button"
      aria-disabled={!serverReachable}
      aria-describedby={serverReachable ? undefined : reasonId}
      onclick={() => {
        if (serverReachable) onTv();
      }}
    >
      <span class="pill">
        <Icon name="tv" />
        {#if tvRunning}<i class="dot"></i>{t("tvSheet.coverRunning")}
        {:else}{t("tvSheet.coverButton")}{/if}
      </span>
    </button>
    {#if !serverReachable}
      <span id={reasonId} class="sr-only">{t("share.needsServer")}</span>
    {/if}
  {/if}
</div>

<style>
  .cover {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-content: flex-end;
    gap: 8px;
    aspect-ratio: 16 / 9;
    padding: 12px 14px;
    overflow: hidden;
    border-radius: var(--gl-radius-large);
    background: var(--gl-hover);
  }
  .cover img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .cover::after {
    content: "";
    position: absolute;
    inset: 0;
    background: radial-gradient(120% 90% at 50% 40%, transparent 55%, var(--gl-photo-vignette));
    pointer-events: none;
  }
  button {
    z-index: 1;
    display: flex;
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    cursor: pointer;
  }
  /* Play's hit area is the whole cover; the TV button lies above it. */
  .preview::after {
    content: "";
    position: absolute;
    inset: 0;
  }
  .preview:focus-visible {
    outline: none;
  }
  .preview:focus-visible::after {
    border-radius: var(--gl-radius-large);
    outline: var(--gl-focus-ring-photo);
    outline-offset: calc(-2 * var(--gl-focus-width));
    box-shadow: inset 0 0 0 calc(var(--gl-focus-offset) + 2 * var(--gl-focus-width))
      var(--gl-focus-band);
  }
  .tv {
    z-index: 2;
    border-radius: var(--gl-radius-small);
  }
  .tv:focus-visible {
    outline: var(--gl-focus-ring-photo);
    outline-offset: var(--gl-focus-offset);
    box-shadow: var(--gl-focus-band-photo);
  }
  .tv[aria-disabled="true"] {
    cursor: default;
  }
  .tv[aria-disabled="true"] .pill {
    color: var(--gl-muted);
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: var(--gl-hit-min);
    padding: 6px 12px;
    border-radius: var(--gl-radius-small);
    background: var(--gl-surface);
    color: var(--gl-ink);
    white-space: nowrap;
    font-size: var(--gl-size-small);
    font-weight: var(--gl-weight-medium);
  }
  .play {
    background: var(--gl-accent);
    color: var(--gl-accent-ink);
  }
  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--gl-mint);
  }
  .pill.pulse {
    animation: nudge calc(5 * var(--gl-motion-base)) var(--gl-ease) 1;
  }
  @keyframes nudge {
    0% {
      box-shadow: 0 0 0 0 color-mix(in srgb, var(--gl-accent) 90%, transparent);
      transform: scale(1);
    }
    40% {
      transform: scale(1.1);
    }
    100% {
      box-shadow: 0 0 0 22px color-mix(in srgb, var(--gl-accent) 0%, transparent);
      transform: scale(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .pill.pulse {
      animation: none;
    }
  }
</style>
