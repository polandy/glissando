import { EMBED_FONT_FILES, packagedFileName } from "../src/export-player/embed-fonts.ts";
import type { CardFontFile } from "../src/player/card-fonts.ts";
import { COMMITTED_LICENSES } from "./committed-licenses.ts";

/** A repository file and its path in the package. */
interface PackagedFile {
  readonly from: string;
  readonly to: string;
}

function licensePathOf(font: CardFontFile): string {
  const license = COMMITTED_LICENSES.find((entry) => entry.name === font.family);
  if (license === undefined) {
    throw new Error(
      `no licence is committed for the font "${font.family}"; add it to COMMITTED_LICENSES`,
    );
  }
  return license.licenseFilePath;
}

/** The embed package's font files, each followed by its licence (ADR-0066). */
export function embedFontPackage(
  files: readonly CardFontFile[] = EMBED_FONT_FILES,
): readonly PackagedFile[] {
  return files
    .flatMap((font) => [font.assetPath, licensePathOf(font)])
    .map((from) => ({ from, to: packagedFileName(from) }));
}
