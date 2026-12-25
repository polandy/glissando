<script lang="ts">
  import type { RemoteScreen, ShowOnScreen } from "../../remote-page/remote-screen";
  import type { Command } from "../../tv-remote/tv-protocol";
  import Header from "../components/Header.svelte";
  import Icon from "../components/Icon.svelte";
  import Notice from "../components/Notice.svelte";
  import Separated from "../components/Separated.svelte";
  import { SEPARATOR } from "../components/separator";
  import Slider from "../components/Slider.svelte";
  import { getTranslator } from "../i18n/context";

  /** The TV's remote as a screen of the app (docs/dev/app/TV_REMOTE_SCREEN.md). */
  let {
    screen,
    tvCode,
    title,
    coverUrl,
    hasMusic,
    onCommand,
    onTryAgain,
    onBack,
  }: {
    screen: RemoteScreen;
    tvCode: string;
    title: string;
    coverUrl: string;
    hasMusic: boolean;
    onCommand: (command: Command) => void;
    onTryAgain: () => void;
    onBack: () => void;
  } = $props();

  const { t, formatDuration } = getTranslator();
  const PERCENT = 100;
  const PILLS = {
    connecting: "connecting",
    lost: "reconnecting",
    tvAway: "tvAway",
    showing: "showing",
  } as const;
  const PLAYBACK = { playing: "playing", finished: "finished" } as const;
  const COMMANDS = {
    play: { type: "play" },
    pause: { type: "pause" },
    previous: { type: "previous" },
    next: { type: "next" },
    startOver: { type: "restart" },
    disconnect: { type: "disconnect" },
    seek: { type: "seek" },
    volume: { type: "volume" },
  } as const;

  const show = $derived(screen.show);
  const off = $derived(!screen.controlsEnabled);
  const lost = $derived(screen.pill === PILLS.lost);
  const playing = $derived(show?.playback === PLAYBACK.playing);
  const finished = $derived(show?.playback === PLAYBACK.finished);
  const pictureLine = ({ pictureNumber: number, pictureCount: count, playback }: ShowOnScreen) =>
    // Without the TV nobody knows whether it still plays.
    t("tvRemote.pictureOf", { number, count }) + (off ? "" : SEPARATOR + t(`tvRemote.${playback}`));
  const status = $derived.by(() => {
    if (screen.pill === PILLS.tvAway) return t("tvRemote.tvAway");
    // Connected, the TV may still be loading what it was sent.
    return screen.pill === PILLS.connecting || lost || show === null
      ? t("tvRemote.connecting")
      : t("tvRemote.showing", { code: tvCode });
  });
</script>

<div class="screen">
  <Header crumbs={[t("start.library"), title, t("tvRemote.crumb")]} {onBack} />
  <main class="content">
    {#if !screen.ended}
      <p class="status" role="status">
        {#if screen.pill === PILLS.showing && show !== null}<i class="dot"></i>{/if}{status}
      </p>
    {/if}
    <img class="cover" src={coverUrl} alt="" />
    <div>
      <h1 class="title">{title}</h1>
      {#if !screen.ended}
        <p class="picture">
          {#if show !== null}
            <Separated text={pictureLine(show)} />
          {/if}
        </p>
      {/if}
    </div>
    {#if screen.ended}
      <Notice tone="warn">{t("tvRemote.ended")}</Notice>
      <button class="btn primary large" type="button" onclick={onBack}>
        {t("tvRemote.backToSlideshow")}
      </button>
    {:else}
      {#if screen.needsTvOkNote}<Notice tone="warn">{t("tvRemote.needsTvOkNote")}</Notice>{/if}
      <Slider
        label={t("tvRemote.position")}
        value={show?.positionSeconds ?? 0}
        max={show?.durationSeconds ?? 0}
        step="any"
        format={formatDuration}
        disabled={off}
        onChange={(value) => onCommand({ ...COMMANDS.seek, value })}
      />
      <div class="pad">
        <button
          class="btn"
          type="button"
          aria-label={t("tvRemote.previous")}
          disabled={off}
          onclick={() => onCommand(COMMANDS.previous)}
        >
          <Icon name="chevronLeft" />
        </button>
        <button
          class="btn"
          class:primary={!finished}
          type="button"
          aria-label={playing ? t("tvRemote.pause") : t("tvRemote.play")}
          disabled={off}
          onclick={() =>
            onCommand(playing ? COMMANDS.pause : finished ? COMMANDS.startOver : COMMANDS.play)}
        >
          <Icon name={playing ? COMMANDS.pause.type : COMMANDS.play.type} />
        </button>
        <button
          class="btn"
          type="button"
          aria-label={t("tvRemote.next")}
          disabled={off}
          onclick={() => onCommand(COMMANDS.next)}
        >
          <Icon name="chevronRight" />
        </button>
      </div>
      {#if hasMusic}
        <div class="volume">
          <Icon name="volume" />
          <Slider
            label={t("tvRemote.volume")}
            value={Math.round((show?.volume ?? 0) * PERCENT)}
            max={PERCENT}
            step={1}
            format={(percent) => `${percent} %`}
            disabled={off}
            onChange={(percent) => onCommand({ ...COMMANDS.volume, value: percent / PERCENT })}
          />
        </div>
      {/if}
      <div class="session">
        <button
          class="btn"
          class:primary={finished}
          type="button"
          disabled={off}
          onclick={() => onCommand(COMMANDS.startOver)}
        >
          {t("tvRemote.startOver")}
        </button>
        <button class="btn" type="button" onclick={() => onCommand(COMMANDS.disconnect)}>
          {t("tvRemote.disconnect")}
        </button>
      </div>
      {#if lost}<Notice tone="warn">{t("tvRemote.lost")}</Notice>{/if}
      {#if screen.tvAwayNote}<Notice tone="warn">{t("tvRemote.tvAwayNote")}</Notice>{/if}
      {#if screen.failedCommand !== null}
        <Notice tone="error">
          {t("tvRemote.commandFailed")}
          {#snippet actions()}
            <button class="btn" type="button" onclick={onTryAgain}>{t("server.tryAgain")}</button>
          {/snippet}
        </Notice>
      {/if}
    {/if}
  </main>
</div>

<style>
  .content {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--gl-space-16);
    width: 100%;
    max-width: 480px;
    margin-inline: auto;
  }
  p {
    margin: 0;
  }
  /* The lines keep their height while empty, so the controls below stay where they are. */
  .status {
    display: flex;
    align-items: center;
    gap: var(--gl-space-8);
    min-height: 1.5em;
    font-weight: var(--gl-weight-semibold);
  }
  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--gl-mint);
  }
  .cover {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 9;
    object-fit: cover;
    border-radius: var(--gl-radius-large);
    background: var(--gl-hover);
  }
  .title {
    overflow-wrap: anywhere;
  }
  .picture {
    min-height: 1.5em;
    margin-top: var(--gl-space-6);
    color: var(--gl-muted);
    font-variant-numeric: tabular-nums;
  }
  .pad {
    display: flex;
    justify-content: center;
    gap: var(--gl-space-16);
  }
  .pad .btn {
    --gl-icon-size: var(--gl-size-icon-large);
    width: 64px;
    height: 64px;
    padding: 0;
    border-radius: 50%;
  }
  .volume {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: var(--gl-space-12);
    color: var(--gl-muted);
  }
  .session {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--gl-space-12);
  }
</style>
