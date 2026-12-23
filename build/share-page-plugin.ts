import type { Plugin } from "vite";
import { sharePageLanguages } from "../src/app/share-page/share-page-languages.ts";
import { CARD_FONT_FILES, cardFontFaceRule } from "../src/player/card-fonts.ts";
import { sharePageHtml } from "../src/share-page/share-page-html.ts";
import { captionFontDataUrl, fontDataUrl } from "./export-player-bundle.ts";
import { buildPlayerPage, DESIGN_TOKENS } from "./export-player-plugin.ts";
import { fontFacesOf, inlineFontFaces } from "./remote-page-styles.ts";

/** Caddy answers every `/s/<token>` with this file (docs/dev/SHARE_LINK.md). */
export const SHARE_PAGE_FILE = "share.html";
/** The share page as text, for its browser test; typed in src/share-page/testing/. */
export const SHARE_PAGE_MODULE = "virtual:glissando-share-page";
const RESOLVED_SHARE_PAGE_MODULE = `\0${SHARE_PAGE_MODULE}`;
const SHARE_PAGE_ENTRY = "src/share-page/main.ts";
const WORDMARK_FONT_TOKEN = "--gl-font-wordmark";

/** Builds the share link page as `share.html`, all inline; the virtual module is for its test. */
export function sharePagePlugin(): Plugin {
  let root = "";
  return {
    name: "glissando:share-page",
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      return id === SHARE_PAGE_MODULE ? RESOLVED_SHARE_PAGE_MODULE : null;
    },
    async load(id) {
      if (id !== RESOLVED_SHARE_PAGE_MODULE) return null;
      const page = await sharePage(root, (path) => this.fs.readFile(path));
      return `export default ${JSON.stringify(page)};\n`;
    },
    async generateBundle() {
      const page = await sharePage(root, (path) => this.fs.readFile(path));
      this.emitFile({ type: "asset", fileName: SHARE_PAGE_FILE, source: page });
    },
  };
}

async function sharePage(
  root: string,
  readFile: (path: string) => Promise<Uint8Array>,
): Promise<string> {
  const { script, style, fontBytes, cardFontBytes } = await buildPlayerPage(
    root,
    SHARE_PAGE_ENTRY,
    readFile,
  );
  const tokens = new TextDecoder().decode(await readFile(`${root}/${DESIGN_TOKENS}`));
  const wordmarkFaces = fontFacesOf(tokens, WORDMARK_FONT_TOKEN);
  return sharePageHtml({
    wordmarkFontFaces: await inlineFontFaces(wordmarkFaces, root, readFile),
    languages: sharePageLanguages(),
    style,
    captionFontDataUrl: captionFontDataUrl(fontBytes),
    // It cannot know which card style a slideshow uses, so it embeds every card font.
    cardFontFaceRules: CARD_FONT_FILES.map((file) => {
      const bytes = cardFontBytes[file.assetPath];
      if (bytes === undefined) {
        throw new Error(`the export player did not bundle the card font ${file.assetPath}`);
      }
      return cardFontFaceRule(file, fontDataUrl(bytes));
    }),
    script,
  });
}
