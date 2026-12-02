<script lang="ts">
  import Separated from "../components/Separated.svelte";
  import { MILLISECONDS_PER_SECOND } from "../../player";
  import { getTranslator } from "../i18n/context";
  import { pictureLengthNotice, type NoticeInput } from "./picture-length-notice";

  /** One line on how pictures meet the music; warning tint for a large gap (ADR-0023). */
  let {
    playlist,
    onRepeatMusic,
  }: {
    playlist: NoticeInput;
    /** `undefined`: the playlist plays once. */
    onRepeatMusic: (repeatMusic: true | undefined) => void;
  } = $props();

  const { t, formatDuration, formatTenthSeconds } = getTranslator();
  const seconds = (ms: number) => ms / MILLISECONDS_PER_SECOND;

  const notice = $derived(pictureLengthNotice(playlist));
</script>

<p
  class="length-notice"
  class:warning={notice.kind === "music-ends-early" && notice.tone === "warning"}
>
  {#if notice.kind === "music-ends-early"}
    {t("music.noticeMusicEndsEarly", { time: formatDuration(seconds(notice.overMs)) })}
    <button type="button" class="link" onclick={() => onRepeatMusic(true)}>
      {t("music.repeatMusic")}
    </button>
  {:else if notice.kind === "fitted"}
    <Separated
      text={t("music.noticeFitted", { seconds: formatTenthSeconds(seconds(notice.shareMs)) })}
    />
  {:else if notice.kind === "repeats"}
    <Separated
      text={t("music.noticeRepeats", { duration: formatDuration(seconds(notice.slideshowMs)) })}
    />
  {:else if notice.kind === "fades-out"}
    <Separated
      text={t("music.noticeFadesOut", { duration: formatDuration(seconds(notice.slideshowMs)) })}
    />
  {:else}
    <Separated
      text={t("music.noticeEndsWithMusic", {
        duration: formatDuration(seconds(notice.slideshowMs)),
      })}
    />
  {/if}
</p>

<style>
  .length-notice {
    margin: 0;
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
  .length-notice.warning {
    padding: 8px 10px;
    border-radius: var(--gl-radius);
    background: color-mix(in srgb, var(--gl-lemon) 22%, var(--gl-surface));
    color: var(--gl-ink);
  }
  .link {
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--gl-ink);
    font: inherit;
    font-weight: var(--gl-weight-semibold);
    text-decoration: underline;
    cursor: pointer;
  }
</style>
