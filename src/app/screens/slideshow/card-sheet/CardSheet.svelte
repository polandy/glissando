<script lang="ts">
  import type { StoredCard } from "../../../../library/stored-slideshow";
  import { radioGroupKeys } from "../../../components/radio-group-keys";
  import SectionHead from "../../../components/SectionHead.svelte";
  import Sheet from "../../../components/Sheet.svelte";
  import { getTranslator } from "../../../i18n/context";
  import type { MotionPreviewPorts } from "../../../picture-editor/motion-preview";
  import type { CardEntrance } from "../../../../player/slideshow";
  import type { PictureTile } from "../../view-models";
  import CardBackgroundPicker from "./CardBackgroundPicker.svelte";
  import CardEntrancePicker from "./CardEntrancePicker.svelte";
  import CardPreview from "./CardPreview.svelte";
  import CardStylePicker from "./CardStylePicker.svelte";
  import CardTitleFields from "./CardTitleFields.svelte";

  /** The title/closing slide sheet (TITLE_SLIDES.md); an absent card is a draft that is stored on "Add", never on open. */
  let {
    kind,
    card: initialCard,
    draftCard,
    pictures,
    previewPorts,
    reducedMotion,
    onChange,
    onRemove,
    onClose,
  }: {
    kind: "opening" | "closing";
    /** Absent while the card is new; `draftCard` then gives its defaults, stored only on "Add". */
    card: StoredCard | undefined;
    draftCard: () => StoredCard;
    pictures: readonly PictureTile[];
    previewPorts: MotionPreviewPorts;
    reducedMotion: boolean;
    onChange: (card: StoredCard) => void;
    onRemove: () => void;
    onClose: () => void;
  } = $props();

  const { t } = getTranslator();

  // The card is read once, when the sheet opens; later changes come back down through onChange.
  // svelte-ignore state_referenced_locally
  let card = $state<StoredCard>(initialCard ?? draftCard());
  // svelte-ignore state_referenced_locally
  const isNew = initialCard === undefined;

  let titleField = $state<HTMLInputElement>();

  function focusTitle(): void {
    titleField?.focus();
  }

  function update(next: StoredCard): void {
    card = next;
    if (!isNew) {
      onChange(next);
    }
  }

  // Picking an entrance is the one edit that replays; this token tells CardPreview.
  let entranceReplayToken = $state(0);

  function updateEntrance(entrance: CardEntrance): void {
    entranceReplayToken += 1;
    update({ ...card, entrance });
  }

  function done(): void {
    if (isNew) {
      onChange(card);
    }
    onClose();
  }

  function remove(): void {
    onRemove();
    onClose();
  }

  const sheetTitle = $derived(
    kind === "opening" ? t("cards.openingSheetTitle") : t("cards.closingSheetTitle"),
  );
  const doneLabel = $derived(
    isNew
      ? kind === "opening"
        ? t("cards.addOpening")
        : t("cards.addClosing")
      : t("slideshow.done"),
  );
  const removeLabel = $derived(
    kind === "opening" ? t("cards.removeOpening") : t("cards.removeClosing"),
  );
  const motionActive = $derived(card.background.kind === "picture" && card.motion);
  const hint = $derived(
    kind === "opening"
      ? motionActive
        ? t("cards.hintOpeningMotion")
        : t("cards.hintOpeningStill")
      : motionActive
        ? t("cards.hintClosingMotion")
        : t("cards.hintClosingStill"),
  );
</script>

<Sheet labelId="card-sheet-title" gap="roomy" onOpen={focusTitle} {onClose}>
  <SectionHead id="card-sheet-title" title={sheetTitle} own={false} />

  <CardPreview {card} {pictures} {previewPorts} {reducedMotion} {entranceReplayToken} />

  <CardTitleFields
    {kind}
    title={card.title}
    subtitle={card.subtitle}
    bind:titleField
    onTitleChange={(title) => update({ ...card, title })}
    onSubtitleChange={(subtitle) => update({ ...card, subtitle })}
  />

  <CardStylePicker style={card.style} onChange={(style) => update({ ...card, style })} />

  <CardEntrancePicker entrance={card.entrance} onChange={updateEntrance} />

  <CardBackgroundPicker
    background={card.background}
    motion={card.motion}
    {pictures}
    {kind}
    onChange={(background) => update({ ...card, background })}
    onMotionChange={(motion) => update({ ...card, motion })}
  />

  <section class="field">
    <SectionHead id="card-position-title" title={t("cards.positionLabel")} own={false} />
    <div
      class="kind-toggle"
      role="radiogroup"
      aria-labelledby="card-position-title"
      use:radioGroupKeys
    >
      <button
        class="option"
        class:checked={card.position === "centre"}
        type="button"
        role="radio"
        aria-checked={card.position === "centre"}
        tabindex={card.position === "centre" ? 0 : -1}
        onclick={() => update({ ...card, position: "centre" })}
      >
        {t("cards.position-centre")}
      </button>
      <button
        class="option"
        class:checked={card.position === "bottom-left"}
        type="button"
        role="radio"
        aria-checked={card.position === "bottom-left"}
        tabindex={card.position === "bottom-left" ? 0 : -1}
        onclick={() => update({ ...card, position: "bottom-left" })}
      >
        {t("cards.position-bottom-left")}
      </button>
    </div>
  </section>

  <p class="hint">{hint}</p>

  <footer>
    {#if !isNew}
      <button class="btn small ghost" type="button" onclick={remove}>{removeLabel}</button>
    {/if}
    <button class="btn primary" type="button" onclick={done}>{doneLabel}</button>
  </footer>
</Sheet>

<style>
  .field {
    display: grid;
    gap: 8px;
  }
  .kind-toggle {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .option {
    padding: 8px;
    border: 1px solid var(--gl-line);
    border-radius: var(--gl-radius);
    background: var(--gl-raised);
    color: inherit;
    cursor: pointer;
  }
  .option.checked {
    border-color: var(--gl-accent);
    background: color-mix(in srgb, var(--gl-accent) 14%, var(--gl-raised));
  }

  @media (pointer: coarse) {
    .option {
      min-height: var(--gl-hit-min);
    }
  }
  .hint {
    margin: 0;
    color: var(--gl-muted);
    font-size: var(--gl-size-meta);
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  footer .primary {
    margin-inline-start: auto;
  }
</style>
