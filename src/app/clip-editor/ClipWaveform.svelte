<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import { getTranslator } from "../i18n/context";
  import WaveBars from "../music-editor/WaveBars.svelte";
  import WaveReading from "../music-editor/WaveReading.svelte";
  import { waveformPeaks } from "../music-editor/waveform-peaks";
  import { barCountFor } from "../music-editor/waveform-scale";
  import type { ClipSoundWave } from "./clip-sound-wave";
  import type { Excerpt } from "./clip-excerpt";

  /** Ink bars inside the excerpt, faint outside; captions for no sound or unreadable sound. */
  let {
    wave,
    excerpt,
    sourceMs,
    soundOff,
    width,
  }: {
    wave: ClipSoundWave | null;
    excerpt: Excerpt;
    sourceMs: number;
    soundOff: boolean;
    width: number;
  } = $props();

  const bars = $derived.by(() => {
    const count = barCountFor(width);
    const heights =
      wave?.kind === "peaks" ? waveformPeaks(wave.peaks, count) : Array<number>(count).fill(0);
    return heights.map((height, index) => {
      const atMs = ((index + 0.5) / count) * sourceMs;
      return { share: height, inside: atMs >= excerpt.startMs && atMs <= excerpt.endMs };
    });
  });

  const { t } = getTranslator();
</script>

<div class="wave">
  {#if wave?.kind === "no sound"}
    <p class="empty">{t("clip.noSound")}</p>
  {:else if wave?.kind === "unreadable"}
    <p class="empty">
      <span class="warn"><Icon name="alert" /></span>{t("clip.soundUnreadable")}
    </p>
  {:else if wave === null}
    <WaveReading text={t("clip.soundReading")} />
  {:else}
    <WaveBars {bars} muted={soundOff} />
  {/if}
</div>

<style>
  .wave {
    position: absolute;
    inset: 4px 0;
  }
  .empty {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    margin: 0;
    color: var(--gl-muted);
    font-size: var(--gl-size-caption);
    pointer-events: none;
  }
  .warn {
    display: flex;
    color: var(--gl-warn-icon);
    --gl-icon-size: var(--gl-size-icon-small);
  }
</style>
