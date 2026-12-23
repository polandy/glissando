import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { embedFontPackage } from "./embed-font-package";

const PROJECT_ROOT = new URL("../", import.meta.url);

describe("the fonts in the embed's package", () => {
  it("packs each font with its licence", () => {
    expect(embedFontPackage()).toEqual([
      {
        from: "assets/fonts/instrumentsans-latin-wght400-600.woff2",
        to: "instrumentsans-latin-wght400-600.woff2",
      },
      { from: "assets/fonts/OFL-instrument-sans.txt", to: "OFL-instrument-sans.txt" },
      {
        from: "assets/fonts/bricolagegrotesque-latin-wght700.woff2",
        to: "bricolagegrotesque-latin-wght700.woff2",
      },
      { from: "assets/fonts/OFL-bricolage-grotesque.txt", to: "OFL-bricolage-grotesque.txt" },
    ]);
  });

  it("packs only files that are committed", () => {
    const files = embedFontPackage();

    expect(files).not.toEqual([]);
    for (const { from } of files) {
      expect(readFileSync(new URL(from, PROJECT_ROOT), "utf8"), from).not.toBe("");
    }
  });

  it("refuses a font without a committed licence", () => {
    const unlicensed = {
      assetPath: "assets/fonts/unlicensed.woff2",
      family: "Unlicensed Sans",
      weight: "400",
      style: "normal",
    } as const;

    expect(() => embedFontPackage([unlicensed])).toThrow(
      'no licence is committed for the font "Unlicensed Sans"; add it to COMMITTED_LICENSES',
    );
  });
});
