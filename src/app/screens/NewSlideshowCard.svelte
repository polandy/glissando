<script lang="ts">
  import Icon from "../components/Icon.svelte";
  import { getTranslator } from "../i18n/context";
  import { newSlideshowLabel } from "../start/new-slideshow-state";

  let {
    onCreate,
    createBlocked = false,
    bringingIn = false,
  }: {
    onCreate: () => void;
    /** The pictures of another slideshow still come in. */
    createBlocked?: boolean;
    /** The first picture chosen for it is not stored yet. */
    bringingIn?: boolean;
  } = $props();
  const { t } = getTranslator();
</script>

<button
  class="new"
  type="button"
  disabled={createBlocked || bringingIn}
  aria-busy={bringingIn}
  title={createBlocked ? t("import.oneAtATime") : undefined}
  onclick={onCreate}
>
  <Icon name="plus" />{t(newSlideshowLabel(bringingIn))}
</button>

<style>
  .new {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 8px;
    min-height: 200px;
    border: 1.5px dashed var(--gl-line);
    border-radius: var(--gl-radius-large);
    background: transparent;
    color: var(--gl-muted);
    font: inherit;
    font-weight: var(--gl-weight-semibold);
    cursor: pointer;
  }
  /* Busy is not greyed out: its text is news, not an offer withheld. */
  .new[aria-busy="true"] {
    border-color: var(--gl-mint);
    border-style: solid;
    color: var(--gl-ink);
  }
  .new:disabled {
    cursor: default;
  }
  .new:disabled[aria-busy="false"] {
    opacity: 0.45;
  }
  .new:hover:not(:disabled) {
    border-color: var(--gl-accent);
    color: var(--gl-ink);
  }
</style>
