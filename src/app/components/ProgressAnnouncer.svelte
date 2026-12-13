<script lang="ts">
  import { getTranslator } from "../i18n/context";
  import { announcedPercent } from "./progress-announcement";

  /** A screen-reader-only live region that names a running job and its progress in coarse steps;
   * it stays mounted so a start is announced too, empty while `active` is off. */
  let {
    label,
    fraction,
    active = true,
  }: { label: string; fraction: number; active?: boolean } = $props();

  const { t } = getTranslator();
  const text = $derived(
    !active ? "" : t("common.progressAnnouncement", { label, percent: announcedPercent(fraction) }),
  );
</script>

<span class="sr-only" role="status">{text}</span>

<style>
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
