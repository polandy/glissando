<script lang="ts">
  import Separator from "../components/Separator.svelte";
  import type { Snippet } from "svelte";
  import { getTranslator } from "../i18n/context";
  import DropZone from "./DropZone.svelte";

  /** While `linking` a server slideshow, files from this device go into a device copy. */
  let {
    linking,
    sources,
    onFiles,
    onError,
    onPickFiles,
    onPickFolder,
  }: {
    linking: boolean;
    /** The boxes below the drop zone. */
    sources: Snippet;
    onFiles: (files: readonly File[]) => void;
    onError: (error: unknown) => void;
    onPickFiles: () => void;
    onPickFolder: () => void;
  } = $props();

  const { t } = getTranslator();
  let choosePictures: HTMLButtonElement | undefined = $state();

  /** The focus has nowhere of its own to go once the strip it led to empties. */
  export function focusChoose(): void {
    choosePictures?.focus();
  }
</script>

{#if linking}
  <div class="sources immich-first">{@render sources()}</div>
  <DropZone icon="image" {onFiles} {onError}>
    <b>{t("server.devicePictures")}</b>
    <small class="hint">{t("server.copyToAdd")}</small>
    <button bind:this={choosePictures} class="btn" type="button" onclick={onPickFiles}>
      {t("import.chooseFiles")}
    </button>
  </DropZone>
{:else}
  <DropZone icon="image" {onFiles} {onError}>
    <button bind:this={choosePictures} class="btn primary" type="button" onclick={onPickFiles}>
      {t("import.pickPictures")}
    </button>
    <span>
      {t("import.or")}
      <button class="btn ghost inline" type="button" onclick={onPickFolder}>
        {t("import.pickFolder")}
      </button><Separator />{t("import.dropHint")}
    </span>
    <span class="formats">{t("import.pictureFormats")}</span>
  </DropZone>
  <div class="sources">{@render sources()}</div>
{/if}

<style>
  .hint {
    max-width: 44ch;
    color: var(--gl-muted);
  }
  .sources {
    display: grid;
    gap: 10px;
  }
  .inline {
    height: auto;
    padding: 0 4px;
    font-size: inherit;
  }
  .formats {
    font-size: var(--gl-size-small);
    color: var(--gl-muted);
  }
</style>
