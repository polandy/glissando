<script lang="ts">
  import { MAX_TITLE_LENGTH } from "../../library/slideshow-edits";
  import { initialOf } from "../components/initial-of";
  import Dialog from "../components/Dialog.svelte";
  import { getTranslator } from "../i18n/context";

  /** Renames a slideshow from the library; an empty title means the automatic one. */
  let {
    title,
    onRename,
    onCancel,
  }: {
    title: string;
    onRename: (typed: string) => void;
    onCancel: () => void;
  } = $props();

  const { t } = getTranslator();

  let typed = $state(initialOf(() => title));

  function startEditing(input: HTMLInputElement): void {
    input.focus();
    input.select();
  }

  function keydown(event: KeyboardEvent): void {
    if (event.key === "Enter") {
      event.preventDefault();
      onRename(typed);
    }
  }
</script>

<Dialog
  title={t("slideshow.rename")}
  message={t("slideshow.titleHint")}
  actions={[
    { label: t("common.cancel"), onSelect: onCancel },
    { label: t("card.rename"), tone: "primary", onSelect: () => onRename(typed) },
  ]}
  {onCancel}
>
  <input
    class="title-input"
    bind:value={typed}
    maxlength={MAX_TITLE_LENGTH}
    aria-label={t("slideshow.titleInput")}
    use:startEditing
    onkeydown={keydown}
  />
</Dialog>

<style>
  .title-input {
    width: 100%;
    min-height: 44px;
    margin-bottom: 8px;
    padding: 3px 10px;
    border: 1.5px solid var(--gl-accent);
    border-radius: var(--gl-radius-tile);
    background: var(--gl-raised);
    color: var(--gl-ink);
    font: inherit;
  }
</style>
