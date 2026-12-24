<script lang="ts">
  import SectionHead from "../../components/SectionHead.svelte";
  import Sheet from "../../components/Sheet.svelte";
  import { getTranslator } from "../../i18n/context";
  import SetAsidePictures from "../../import/SetAsidePictures.svelte";
  import type { SetAsideOffer } from "./set-aside-offer";

  /** The pictures the import set aside; it closes once the last one is taken in. */
  let {
    groups,
    count,
    pictures,
    urls,
    onTakeIn,
    onTakeAllIn,
    onClose,
  }: Omit<SetAsideOffer, "onForget"> & {
    /** "Done", the scrim, Esc, or nothing left to take in. */
    onClose: () => void;
  } = $props();

  const { t } = getTranslator();
  const TITLE_ID = "set-aside-title";
</script>

<Sheet labelId={TITLE_ID} {onClose}>
  <SectionHead id={TITLE_ID} title={t("cull.setAside", { count })} own={false} />
  <SetAsidePictures
    headingId={TITLE_ID}
    {groups}
    {count}
    {pictures}
    {urls}
    {onTakeIn}
    {onTakeAllIn}
    onEmptied={onClose}
  />
  <footer>
    <button class="btn primary" type="button" onclick={onClose}>{t("slideshow.done")}</button>
  </footer>
</Sheet>

<style>
  footer {
    display: flex;
    justify-content: flex-end;
  }
</style>
