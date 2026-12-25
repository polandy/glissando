<script lang="ts">
  import { inBackground } from "../errors/background";
  import { HIDDEN_BOX, type ImmichBox } from "../immich/immich-view";
  import { PICTURE_TYPES } from "../import/picture-types";
  import type { NewSlideshowFlow } from "./new-slideshow-flow";
  import NewSlideshowSheet from "./NewSlideshowSheet.svelte";

  /** The way in for every "New slideshow": the browser's choosers and the sheet of sources. */
  let {
    flow,
    immich,
    onImmich,
  }: {
    flow: Pick<NewSlideshowFlow, "begin" | "take">;
    immich: ImmichBox;
    onImmich: () => void;
  } = $props();

  const folder = "webkitdirectory" in HTMLInputElement.prototype;
  let asking = $state(false);
  let pickFiles: HTMLInputElement;
  let pickFolder: HTMLInputElement;

  export function begin(): void {
    flow.begin(
      { folder, immich: immich.kind !== HIDDEN_BOX },
      { chooseFiles: () => pickFiles.click(), ask: () => (asking = true) },
    );
  }

  function picked(event: Event & { currentTarget: HTMLInputElement }): void {
    const files = [...(event.currentTarget.files ?? [])];
    // Cleared so that picking the same files again still reports a change.
    event.currentTarget.value = "";
    inBackground(flow.take(files));
  }

  function leaveSheet(go: () => void): void {
    asking = false;
    go();
  }
</script>

<input bind:this={pickFiles} type="file" accept={PICTURE_TYPES} multiple hidden onchange={picked} />
<input bind:this={pickFolder} type="file" webkitdirectory hidden onchange={picked} />

{#if asking}
  <NewSlideshowSheet
    {folder}
    {immich}
    onDevice={() => leaveSheet(() => pickFiles.click())}
    onFolder={() => leaveSheet(() => pickFolder.click())}
    onImmich={() => leaveSheet(onImmich)}
    onClose={() => (asking = false)}
  />
{/if}
