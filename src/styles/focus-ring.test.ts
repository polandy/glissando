import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  contrast,
  NON_TEXT_MIN,
  over,
  parseColor,
  type Rgba,
  themes,
  token,
} from "./token-contrast";

type Ring = "app" | "photo" | "player";

const RING_TOKEN: Record<Ring, string> = {
  app: "--gl-focus-ring",
  photo: "--gl-focus-ring-photo",
  player: "--gl-focus-ring-photo",
};

/** Every surface a focusable control of the app sits on, with the ring around it. */
const APP_GROUNDS = [
  "--gl-ground",
  "--gl-surface",
  "--gl-raised",
  "--gl-hover",
  "--gl-accent-tint",
  "--gl-mint-tint",
  "--gl-pair-plate",
];

/** Each file that draws its own focus ring, and where that ring is seen. */
const RINGS: Record<string, Ring> = {
  "src/styles/base.css": "app",
  "src/app/components/ChipRow.svelte": "app",
  "src/app/components/Switch.svelte": "app",
  "src/app/components/RadioGroup.svelte": "app",
  "src/app/picture-editor/TransitionTile.svelte": "app",
  "src/app/picture-editor/LayoutSection.svelte": "app",
  "src/app/picture-editor/PictureFrame.svelte": "photo",
  "src/app/screens/slideshow/LookTile.svelte": "app",
  "src/app/screens/slideshow/LookPictureRow.svelte": "app",
  "src/app/screens/slideshow/MoodTile.svelte": "app",
  "src/app/screens/slideshow/ChapterTile.svelte": "app",
  "src/app/screens/slideshow/StripTile.svelte": "app",
  "src/app/screens/slideshow/PairSplitButton.svelte": "app",
  "src/app/screens/slideshow/PlayPreview.svelte": "photo",
  "src/app/screens/slideshow/PortraitPictureTile.svelte": "app",
  "src/app/screens/slideshow/card-sheet/CardTile.svelte": "app",
  "src/app/screens/slideshow/card-sheet/CardStylePicker.svelte": "app",
  "src/app/clip-editor/ClipScrub.svelte": "app",
  "src/app/clip-editor/ExcerptStrip.svelte": "app",
  "src/app/components/ViewerBottomBar.svelte": "photo",
  "src/app/components/ViewerRoundButton.svelte": "photo",
  "src/export-player/page.css": "player",
  "src/share-page/tv-page.css": "player",
};

const STYLE = /<style[^>]*>([\s\S]*?)<\/style>/g;
const RULE = /([^{}]+)\{([^{}]*)\}/g;
const OUTLINE = /(?:^|;)\s*outline(?:-color)?\s*:\s*([^;]+)/g;

/** Every stylesheet and component under src/, by its repo path; read from disk, as CSS imports arrive empty here. */
const GLOBBED = import.meta.glob("../**/*.{svelte,css}", { query: "?url" });
const repoPath = (key: string) => key.replace(/^\.\.\//, "src/").replace(/^\.\//, "src/styles/");
const styledFiles = Object.keys(GLOBBED).map(repoPath);
const read = (path: string): string =>
  readFileSync(new URL(path.replace(/^src\//, "../"), import.meta.url), "utf8");

function styleOf(path: string): string {
  const text = read(path);
  return path.endsWith(".css") ? text : [...text.matchAll(STYLE)].map((m) => m[1]).join("\n");
}

/** The outline values of every rule that styles a focused element in a file. */
function focusOutlines(path: string): string[] {
  return [...styleOf(path).matchAll(RULE)]
    .filter(([, selector]) => /:focus(-visible)?\b/.test(selector ?? ""))
    .flatMap(([, , body]) => [...(body ?? "").matchAll(OUTLINE)].map((m) => (m[1] ?? "").trim()))
    .filter((value) => value !== "none");
}

/** The colour inside a ring shorthand such as `var(--gl-focus-width) solid var(--gl-focus)`. */
function ringColor(css: string, ring: Ring): Rgba {
  const value = token(css, RING_TOKEN[ring]);
  const color = /solid (.+)$/.exec(value)?.[1];
  if (!color) throw new Error(`${RING_TOKEN[ring]} is not a solid ring: ${value}`);
  return parseColor(css, color);
}

describe("every focus ring in the app", () => {
  it("is drawn with a focus ring token", () => {
    const strays = styledFiles.flatMap((path) =>
      focusOutlines(path)
        .filter(
          (value) => !Object.values(RING_TOKEN).some((ring) => value.includes(`var(${ring})`)),
        )
        .map((value) => `${path}: ${value}`),
    );

    expect(strays).toEqual([]);
  });

  it("is listed here with the ground it is seen on", () => {
    const drawing = styledFiles.filter((path) => focusOutlines(path).length > 0);

    expect(drawing.sort()).toEqual(Object.keys(RINGS).sort());
  });

  it.each(Object.entries(RINGS))("%s uses the ring of its ground", (path, ring) => {
    const outlines = focusOutlines(path);

    expect(outlines.length).toBeGreaterThan(0);
    expect(outlines.every((value) => value.includes(`var(${RING_TOKEN[ring]})`))).toBe(true);
  });
});

describe.each(themes)("the focus ring in the $name theme", ({ css }) => {
  const get = (name: string) => parseColor(css, `var(${name})`);

  it.each(APP_GROUNDS)("shows 3:1 on %s", (ground) => {
    expect(
      contrast(ringColor(css, "app"), over(get(ground), get("--gl-surface"))),
    ).toBeGreaterThanOrEqual(NON_TEXT_MIN);
  });

  it.each(["white", "black"])("shows 3:1 over a %s picture, on its band", (picture) => {
    const band = over(get("--gl-focus-band"), parseColor(css, picture));

    expect(contrast(ringColor(css, "photo"), band)).toBeGreaterThanOrEqual(NON_TEXT_MIN);
  });

  it("shows 3:1 on the black player", () => {
    const player = get("--gl-player-bg");

    expect(contrast(over(ringColor(css, "player"), player), player)).toBeGreaterThanOrEqual(
      NON_TEXT_MIN,
    );
  });

  it("is never the accent, so focused and selected stay apart", () => {
    expect(ringColor(css, "app")).not.toEqual(get("--gl-accent"));
  });
});
