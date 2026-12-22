import { encodeBase64 } from "../src/html-export/base64.ts";
import { assertInlineableScript } from "../src/html-export/inline-script.ts";
import type { BundledNotice, PlayerBundle } from "../src/html-export/ports.ts";

const FONT_DATA_URL_PREFIX = "data:font/woff2;base64,";
/** The design tokens' first `:root` block holds every token with its light value. */
const ROOT_BLOCK = /(?:^|\n):root\s*\{([^}]*)\}/;
const DECLARATION = /(--gl-[\w-]+)\s*:\s*([^;]+);/g;
const TOKEN_USE = /var\(\s*(--gl-[\w-]+)/g;

/** A light-theme `:root` rule for the tokens `pageCss` uses; the exported page is dark anyway. */
export function tokenDeclarations(tokensCss: string, pageCss: string): string {
  const rootBlock = ROOT_BLOCK.exec(tokensCss)?.[1];
  if (rootBlock === undefined) {
    throw new Error("the design tokens have no :root block to take the page's tokens from");
  }
  const defined = new Map(
    [...rootBlock.matchAll(DECLARATION)].map(([, name, value]) => [name, value?.trim()]),
  );
  const ownTokens = new Set([...pageCss.matchAll(DECLARATION)].map(([, name]) => name));
  const wanted: string[] = [];
  const want = (css: string) => {
    for (const [, name] of css.matchAll(TOKEN_USE)) {
      if (name === undefined || wanted.includes(name)) continue;
      const value = defined.get(name);
      // A design token the page overrides in one rule still needs its value for the others.
      if (value === undefined && ownTokens.has(name)) continue;
      if (value === undefined) {
        throw new Error(`the page's CSS uses ${name}, which src/styles/tokens.css does not define`);
      }
      wanted.push(name);
      want(value);
    }
  };
  want(pageCss);
  return `:root{${wanted.map((name) => `${name}:${defined.get(name) ?? ""}`).join(";")}}`;
}

/** The parts of a built file the export player's checks read. */
export type BuiltPlayerFile =
  | {
      readonly type: "chunk";
      readonly fileName: string;
      readonly code: string;
      readonly moduleIds: readonly string[];
    }
  | { readonly type: "asset"; readonly fileName: string; readonly source: string | Uint8Array };

/** Script and stylesheet only, else the build fails; the script must inline unchanged. */
export function bundleParts(files: readonly BuiltPlayerFile[]): {
  script: string;
  style: string;
  moduleIds: readonly string[];
} {
  const chunks = files.filter((file) => file.type === "chunk");
  const styles = files.filter((file) => file.type === "asset" && file.fileName.endsWith(".css"));
  const others = files.filter((file) => file.type !== "chunk" && !file.fileName.endsWith(".css"));
  if (others.length > 0 || chunks.length !== 1) {
    const extra = [...others, ...chunks.slice(1)].map((file) => file.fileName).join(", ");
    throw new Error(
      `the export player must build into one script and one stylesheet, it also emitted ` +
        `${extra}; inline it (a worker as ?worker&inline) so the page stays self-contained`,
    );
  }
  const [chunk] = chunks;
  const [style] = styles;
  if (chunk?.type !== "chunk" || style?.type !== "asset" || styles.length !== 1) {
    throw new Error("the export player's build emitted no stylesheet; import page.css in main.ts");
  }
  assertInlineableScript(chunk.code, `the export player's ${chunk.fileName}`);
  const css =
    typeof style.source === "string" ? style.source : new TextDecoder().decode(style.source);
  return { script: chunk.code, style: css, moduleIds: chunk.moduleIds };
}

/** Script, token CSS and fonts by asset path; share/TV embeds all card fonts, export its own. */
export interface PlayerPageParts {
  readonly script: string;
  readonly style: string;
  readonly fontBytes: Uint8Array;
  readonly cardFontBytes: Readonly<Record<string, Uint8Array>>;
  /** The npm packages the script bundles, named in the exported page's head. */
  readonly notices: readonly BundledNotice[];
}

/** The `PlayerBundle` of a built player page, its fonts as `data:` URLs. */
export function playerBundle(parts: PlayerPageParts): PlayerBundle {
  return {
    script: parts.script,
    style: parts.style,
    captionFontDataUrl: captionFontDataUrl(parts.fontBytes),
    cardFontDataUrls: Object.fromEntries(
      Object.entries(parts.cardFontBytes).map(([assetPath, bytes]) => [
        assetPath,
        fontDataUrl(bytes),
      ]),
    ),
    notices: parts.notices,
  };
}

/** The virtual module's source: the `PlayerBundle` as its default export. */
export function playerBundleModule(parts: PlayerPageParts): string {
  return `export default ${JSON.stringify(playerBundle(parts))};\n`;
}

/** Any font's bytes as a `data:` URL, for an `@font-face` rule. */
export function fontDataUrl(fontBytes: Uint8Array): string {
  return `${FONT_DATA_URL_PREFIX}${encodeBase64(fontBytes)}`;
}

/** The caption font as a `data:` URL, for the page's `@font-face`. */
export function captionFontDataUrl(fontBytes: Uint8Array): string {
  return fontDataUrl(fontBytes);
}
