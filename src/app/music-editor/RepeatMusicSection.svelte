<script lang="ts">
  import Switch from "../components/Switch.svelte";
  import { getTranslator } from "../i18n/context";
  import InfoButton from "./InfoButton.svelte";

  /** Row for repeating the playlist (ADR-0047); always enabled, since repeating is a choice. */
  let {
    on,
    onRepeatMusic,
  }: {
    on: boolean;
    /** `undefined`: the playlist plays once. */
    onRepeatMusic: (repeatMusic: true | undefined) => void;
  } = $props();

  const { t } = getTranslator();
</script>

<section class="row" aria-label={t("music.repeatMusic")}>
  <Switch
    checked={on}
    label={t("music.repeatMusic")}
    showLabel
    onChange={(checked) => onRepeatMusic(checked ? true : undefined)}
  />
  <InfoButton label={t("music.infoRepeatMusic")}>
    <p>{t("music.infoRepeatMusicText")}</p>
  </InfoButton>
</section>

<style>
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
</style>
