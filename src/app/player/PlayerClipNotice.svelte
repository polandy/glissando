<script lang="ts">
  import type { Scheduler } from "../../ui-kit/scheduler";
  import { getTranslator } from "../i18n/context";

  const CLIP_NOTICE_MS = 6000;

  /** Hint over a refused clip's poster: shown on `clipskipped`, dropped after `CLIP_NOTICE_MS`. */
  let { player, scheduler }: { player: EventTarget | null; scheduler: Scheduler } = $props();

  const { t } = getTranslator();
  let shown = $state(false);

  $effect(() => {
    let cancel = () => {};
    const onSkipped = () => {
      cancel();
      shown = true;
      cancel = scheduler.after(CLIP_NOTICE_MS, () => (shown = false));
    };
    player?.addEventListener("clipskipped", onSkipped);
    return () => {
      player?.removeEventListener("clipskipped", onSkipped);
      cancel();
    };
  });
</script>

{#if shown}
  <p class="clip-notice" role="status">{t("player.clipSkipped")}</p>
{/if}
