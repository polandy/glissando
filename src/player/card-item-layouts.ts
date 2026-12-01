import { CARD_STYLE_SPECS, layoutCard, type CardTextSpec } from "./card-layout";
import { cardItemSlices, type CardItemSlice } from "./card-item-layout";
import type { MeasureLine } from "./card-style";
import type { Size } from "./ken-burns";
import type { Card } from "./slideshow";

/** A factory, so `CardItemLayouts` asks once per card and stage, never once per frame. */
export type MeasureFactory = (spec: CardTextSpec, stage: Size) => MeasureLine;

interface CachedSlices {
  readonly stage: Size;
  readonly slices: readonly CardItemSlice[];
}

/** Memoised per card identity and stage: cards are stable across frames (ADR-0032). */
export class CardItemLayouts {
  readonly #measure: MeasureFactory;
  readonly #cache = new WeakMap<Card, CachedSlices>();

  constructor(measure: MeasureFactory) {
    this.#measure = measure;
  }

  /** `card`'s items as slices of its layout, for `stage`. */
  slicesFor(card: Card, stage: Size): readonly CardItemSlice[] {
    const cached = this.#cache.get(card);
    if (cached !== undefined && sameSize(cached.stage, stage)) {
      return cached.slices;
    }
    const spec = CARD_STYLE_SPECS[card.style];
    const measureTitle = this.#measure(spec.title, stage);
    const measureSubtitle = this.#measure(spec.subtitle, stage);
    const layout = layoutCard(card, stage, measureTitle, measureSubtitle);
    const slices = cardItemSlices(card, layout, stage, measureTitle, measureSubtitle);
    this.#cache.set(card, { stage, slices });
    return slices;
  }
}

function sameSize(a: Size, b: Size): boolean {
  return a.width === b.width && a.height === b.height;
}
