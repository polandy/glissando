import { graphemes } from "./caption";
import type { Card, CardEntrance } from "./slideshow";

/** Spaces are never items. */
export type ItemGranularity = "block" | "word" | "letter";

const wordSegmenter = new Intl.Segmenter(undefined, { granularity: "word" });

function granularityOf(entrance: CardEntrance): ItemGranularity {
  switch (entrance) {
    case "words":
      return "word";
    case "letters":
      return "letter";
    default:
      return "block";
  }
}

/** A segment of `text` with its own start offset, in UTF-16 code units from the start. */
export interface TextSegment {
  readonly text: string;
  readonly index: number;
}

/** Punctuation-only and whitespace segments are dropped. */
export function wordSegments(text: string): readonly TextSegment[] {
  return Array.from(wordSegmenter.segment(text))
    .filter((segment) => segment.isWordLike)
    .map((segment) => ({ text: segment.segment, index: segment.index }));
}

/** Spaces are skipped but still advance the offset. */
export function letterSegments(text: string): readonly TextSegment[] {
  const segments: TextSegment[] = [];
  let index = 0;
  for (const grapheme of graphemes(text)) {
    if (grapheme !== " ") {
      segments.push({ text: grapheme, index });
    }
    index += grapheme.length;
  }
  return segments;
}

/** `text` split into its word-like segments; punctuation-only and whitespace segments drop out. */
export function words(text: string): readonly string[] {
  return wordSegments(text).map((segment) => segment.text);
}

/** `text` split into graphemes, spaces excluded since a space is never an item. */
export function letters(text: string): readonly string[] {
  return letterSegments(text).map((segment) => segment.text);
}

/** `card`'s texts in reading order: the title, then the subtitle if it has one. */
function cardTexts(card: Pick<Card, "title" | "subtitle">): readonly string[] {
  return card.subtitle === undefined ? [card.title] : [card.title, card.subtitle];
}

/** How many items `card`'s entrance moves: 1 for a whole-text entrance, else words or letters. */
export function itemCount(card: Pick<Card, "title" | "subtitle" | "entrance">): number {
  const granularity = granularityOf(card.entrance);
  if (granularity === "block") {
    return 1;
  }
  const split = granularity === "word" ? words : letters;
  return cardTexts(card).reduce((total, text) => total + split(text).length, 0);
}

export function itemGranularity(entrance: CardEntrance): ItemGranularity {
  return granularityOf(entrance);
}
