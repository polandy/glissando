<script lang="ts">
  import Sheet from "../components/Sheet.svelte";
  import { getTranslator } from "../i18n/context";
  import {
    HIDDEN_BOX,
    OFFLINE_BOX,
    PROBLEM_BOX,
    PROBLEM_MESSAGES,
    type ImmichBox,
  } from "../immich/immich-view";
  import ShareOption from "../screens/slideshow/share/ShareOption.svelte";

  /** "Where are the pictures?": a row for each source a new slideshow can start from. */
  let {
    folder,
    immich,
    onDevice,
    onFolder,
    onImmich,
    onClose,
  }: {
    /** The browser can pick a folder. */
    folder: boolean;
    immich: ImmichBox;
    onDevice: () => void;
    onFolder: () => void;
    onImmich: () => void;
    onClose: () => void;
  } = $props();

  const { t } = getTranslator();
  const TITLE_ID = "new-slideshow-source-title";
</script>

<Sheet labelId={TITLE_ID} {onClose}>
  <h2 id={TITLE_ID}>{t("start.sourceTitle")}</h2>
  <ShareOption
    icon="image"
    title={t("start.sourceDevice")}
    text={t("start.sourceDeviceText")}
    onChoose={onDevice}
  />
  {#if folder}
    <ShareOption
      icon="folder"
      title={t("start.sourceFolder")}
      text={t("start.sourceFolderText")}
      onChoose={onFolder}
    />
  {/if}
  {#if immich.kind === PROBLEM_BOX}
    <ShareOption
      icon="cloudOff"
      title={t("start.sourceImmich")}
      text={`${t(PROBLEM_MESSAGES[immich.problem])} ${t("immich.detailsInSettings")}`}
    />
  {:else if immich.kind !== HIDDEN_BOX}
    {@const offline = immich.kind === OFFLINE_BOX}
    <ShareOption
      icon="cloud"
      title={t("start.sourceImmich")}
      text={t("start.sourceImmichText") + (offline ? t("start.sourceNeedsConnection") : "")}
      waiting={offline}
      onChoose={onImmich}
    />
  {/if}
  <p class="note">{t("start.sourceNote")}</p>
  <button class="btn ghost" type="button" onclick={onClose}>{t("common.cancel")}</button>
</Sheet>

<style>
  h2,
  .note {
    margin: 0;
  }
  .note {
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
</style>
