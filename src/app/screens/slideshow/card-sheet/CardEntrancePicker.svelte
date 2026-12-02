<script lang="ts">
  import { CARD_ENTRANCES, type CardEntrance } from "../../../../player/slideshow";
  import ChipRow from "../../../components/ChipRow.svelte";
  import SectionHead from "../../../components/SectionHead.svelte";
  import { getTranslator } from "../../../i18n/context";

  /** The Entrance chips (TITLE_SLIDES.md); only reports the pick, the sheet drives the replay. */
  let {
    entrance,
    onChange,
  }: {
    entrance: CardEntrance;
    onChange: (entrance: CardEntrance) => void;
  } = $props();

  const { t } = getTranslator();
</script>

<section class="entrance">
  <SectionHead id="card-entrance-title" title={t("cards.entranceLabel")} own={false} />
  <ChipRow
    choices={CARD_ENTRANCES}
    selected={entrance}
    label={(choice) => t(`cards.entrance-${choice}`)}
    ariaLabelledby="card-entrance-title"
    {onChange}
  />
</section>

<style>
  .entrance {
    display: grid;
    gap: 10px;
  }
</style>
