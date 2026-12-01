import { type CardStyle, type Slideshow } from "./slideshow.ts";

/** Instrument Sans is excluded: every export already embeds it for captions (ADR-0007). */
export interface CardFontFile {
  readonly assetPath: string;
  readonly family: string;
  /** A CSS `font-weight` value: one weight, or a variable font's range. */
  readonly weight: string;
  readonly style: "normal" | "italic";
}

const BRICOLAGE: CardFontFile = {
  assetPath: "assets/fonts/bricolagegrotesque-latin-wght700.woff2",
  family: "Bricolage Grotesque",
  weight: "700",
  style: "normal",
};
const GEIST_MONO: CardFontFile = {
  assetPath: "assets/fonts/geistmono-latin-wght400-500.woff2",
  family: "Geist Mono",
  weight: "400 500",
  style: "normal",
};
const INSTRUMENT_SERIF: CardFontFile = {
  assetPath: "assets/fonts/instrumentserif-latin-wght400.woff2",
  family: "Instrument Serif",
  weight: "400",
  style: "normal",
};
const INSTRUMENT_SERIF_ITALIC: CardFontFile = {
  assetPath: "assets/fonts/instrumentserif-italic-latin-wght400.woff2",
  family: "Instrument Serif",
  weight: "400",
  style: "italic",
};

/** The share page embeds all of these; the HTML export only those its cards use. */
export const CARD_FONT_FILES: readonly CardFontFile[] = [
  BRICOLAGE,
  GEIST_MONO,
  INSTRUMENT_SERIF,
  INSTRUMENT_SERIF_ITALIC,
];

/** The extra files (beyond Instrument Sans) a style's title and subtitle need, by style. */
const STYLE_FONT_FILES: Readonly<
  Record<CardStyle, { readonly title?: CardFontFile; readonly subtitle?: CardFontFile }>
> = {
  modern: { title: BRICOLAGE },
  quiet: {},
  bold: { title: BRICOLAGE, subtitle: GEIST_MONO },
  classic: { title: INSTRUMENT_SERIF, subtitle: INSTRUMENT_SERIF_ITALIC },
};

/** Pure; a slideshow without a card needs none of these (ADR-0032). */
export function cardFontFilesUsedBy(slideshow: Slideshow): readonly CardFontFile[] {
  return cardFontFilesOf(slideshow.slides.flatMap((slide) => slide.card ?? []));
}

/** What a card's fonts depend on: a stored card's as much as a composed one's. */
export interface CardFontNeeds {
  readonly style: CardStyle;
  readonly subtitle?: string | undefined;
}

/** For a page built from a stored, not yet composed slideshow. */
export function cardFontFilesOf(cards: readonly CardFontNeeds[]): readonly CardFontFile[] {
  const files = new Map<string, CardFontFile>();
  for (const card of cards) {
    const spec = STYLE_FONT_FILES[card.style];
    if (spec.title !== undefined) {
      files.set(spec.title.assetPath, spec.title);
    }
    if (card.subtitle !== undefined && spec.subtitle !== undefined) {
      files.set(spec.subtitle.assetPath, spec.subtitle);
    }
  }
  return [...files.values()];
}

/** The video export waits on these so no frame draws with a fallback font. */
export function cardStylesUsedBy(slideshow: Slideshow): readonly CardStyle[] {
  const styles = new Set<CardStyle>();
  for (const slide of slideshow.slides) {
    if (slide.card !== undefined) {
      styles.add(slide.card.style);
    }
  }
  return [...styles];
}

/** `file`'s `@font-face` rule, embedding its bytes as the already-encoded `dataUrl`. */
export function cardFontFaceRule(file: CardFontFile, dataUrl: string): string {
  return (
    `@font-face{font-family:"${file.family}";font-weight:${file.weight};` +
    `font-style:${file.style};src:url(${dataUrl}) format("woff2")}`
  );
}
