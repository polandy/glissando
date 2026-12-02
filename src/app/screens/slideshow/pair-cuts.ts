/** On both tiles of a pair (ADR-0028) a row break or chapter tile separates; the plate opens. */
export const PAIR_CUT_ATTRIBUTE = "data-pair-cut";

/** The classes `StripTile` gives a pair's first and second tile. */
const PAIRED_FIRST = "paired-first";
const PAIRED_SECOND = "paired-second";

/** The grid fills by width, so only the laid-out tiles tell where rows break. */
export function markPairCuts(strip: HTMLElement): void {
  let first: HTMLElement | null = null;
  for (const tile of strip.querySelectorAll<HTMLElement>(
    `:scope > .${PAIRED_FIRST}, :scope > .${PAIRED_SECOND}`,
  )) {
    if (tile.classList.contains(PAIRED_FIRST)) {
      first = tile;
      continue;
    }
    if (first !== null) {
      const cut = first.nextElementSibling !== tile || first.offsetTop !== tile.offsetTop;
      first.toggleAttribute(PAIR_CUT_ATTRIBUTE, cut);
      tile.toggleAttribute(PAIR_CUT_ATTRIBUTE, cut);
      first = null;
    }
  }
}

/** Its arguments are the tiles shown, so a change of them measures again. */
export function pairCuts(...shown: readonly unknown[]): (strip: HTMLElement) => () => void {
  // Only the template's passing of the tiles matters: it makes Svelte re-create the attachment.
  void shown;
  return (strip) => {
    const observer = new ResizeObserver(() => markPairCuts(strip));
    observer.observe(strip);
    markPairCuts(strip);
    return () => observer.disconnect();
  };
}
