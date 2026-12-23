import { embedAssetUrl } from "../embed/asset-url.ts";
import { CAPTION_FONT_NAME, CAPTION_FONT_WEIGHTS } from "../player/caption-layout.ts";
import { cardFontFilesOf, cardFontFilesUsedBy, type CardFontFile } from "../player/card-fonts.ts";
import type { CardStyle, Slideshow } from "../player/slideshow.ts";

/** The card styles the embed composes: the title card's and the chapters'. */
export const EMBED_CARD_STYLES = ["modern", "quiet"] as const satisfies readonly CardStyle[];

const CAPTION_FONT = {
  assetPath: "assets/fonts/instrumentsans-latin-wght400-600.woff2",
  family: CAPTION_FONT_NAME,
  weight: CAPTION_FONT_WEIGHTS,
  style: "normal",
} as const satisfies CardFontFile;

/** Every font file the package carries. */
export const EMBED_FONT_FILES: readonly CardFontFile[] = [
  CAPTION_FONT,
  // Any subtitle will do: it makes the subtitle's font count.
  ...cardFontFilesOf(EMBED_CARD_STYLES.map((style) => ({ style, subtitle: "" }))),
];

/** The files to load before `slideshow` plays. */
export function embedFontFilesFor(slideshow: Slideshow): readonly CardFontFile[] {
  const files: readonly CardFontFile[] = [CAPTION_FONT, ...cardFontFilesUsedBy(slideshow)];
  for (const file of files) {
    if (!EMBED_FONT_FILES.includes(file)) {
      throw new Error(
        `the embed ships no font file for "${file.family}"; compose cards only in EMBED_CARD_STYLES`,
      );
    }
  }
  return files;
}

/** The name a repository file has in the package, which has no folders. */
export function packagedFileName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function embedFontUrl(file: CardFontFile, assetBaseUrl: string): string {
  return embedAssetUrl(packagedFileName(file.assetPath), assetBaseUrl);
}
