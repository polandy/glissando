import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { themes, token } from "./token-contrast";

const light = themes[0].css;

/** Every stylesheet and component under src/, by its repo path; read from disk, as CSS imports arrive empty here. */
const GLOBBED = import.meta.glob("../**/*.{svelte,css}", { query: "?url" });
const repoPath = (key: string) => key.replace(/^\.\.\//, "src/").replace(/^\.\//, "src/styles/");
const styledFiles = Object.keys(GLOBBED).map(repoPath);
const read = (path: string): string =>
  readFileSync(new URL(path.replace(/^src\//, "../"), import.meta.url), "utf8");

describe("spacing tokens", () => {
  const SCALE = [2, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40];

  it.each(SCALE)("--gl-space-%i is that many pixels", (px) => {
    expect(token(light, `--gl-space-${px}`)).toBe(`${px}px`);
  });

  it.each(["src/styles/base.css", "src/styles/app-shell.css"])(
    "%s spaces on the scale by token",
    (path) => {
      const raw = [...read(path).matchAll(/^\s*(?:padding|margin|gap)[a-z-]*:\s*([^;]+);/gm)]
        .map((m) => m[1] ?? "")
        .filter((value) => SCALE.some((px) => new RegExp(`(^|\\s)${px}px\\b`).test(value)));

      expect(raw).toEqual([]);
    },
  );
});

describe("layer tokens", () => {
  const LAYERS = { bar: 5, selection: 10, toast: 20, blocking: 30, player: 40, drag: 50 };
  const USERS = {
    "src/app/components/Toast.svelte": "toast",
    "src/app/components/BlockingOverlay.svelte": "blocking",
    "src/app/components/PictureViewer.svelte": "selection",
    "src/app/screens/slideshow/SelectionBar.svelte": "selection",
    "src/app/screens/slideshow/DragGhost.svelte": "drag",
    "src/app/player/player-overlay.css": "player",
  } as const;

  it.each(Object.entries(LAYERS))("--gl-layer-%s is %i", (name, value) => {
    expect(token(light, `--gl-layer-${name}`)).toBe(String(value));
  });

  it.each(Object.entries(USERS))("%s stacks on --gl-layer-%s", (path, layer) => {
    const zIndexes = [...read(path).matchAll(/z-index:\s*([^;]+);/g)].map((m) => m[1]);

    expect(zIndexes).toContain(`var(--gl-layer-${layer})`);
    expect(zIndexes.filter((value) => /^\d+$/.test(value ?? ""))).toEqual([]);
  });
});

describe("motion tokens", () => {
  const MOTION = {
    "--gl-motion-fast": "120ms",
    "--gl-motion-base": "200ms",
    "--gl-motion-slow": "300ms",
    "--gl-ease": "ease-out",
    "--gl-loop-spin": "1s",
    "--gl-loop-shimmer": "1.4s",
    "--gl-loop-pulse": "1.6s",
    "--gl-loop-sweep": "1.2s",
  };
  /** Content with its own rhythm: the start animation and the playing track's bars. */
  const OWN_TIMING = [
    "src/app/start/StartLogo.svelte",
    "src/app/sample-music/SampleTrackCard.svelte",
  ];
  const SHARED_KEYFRAMES = ["shimmer", "fade", "pulse", "sweep", "spin"];

  it.each(Object.entries(MOTION))("%s is %s", (name, value) => {
    expect(token(light, name)).toBe(value);
  });

  it.each(SHARED_KEYFRAMES)("gl-%s is defined once, in base.css", (name) => {
    const defining = styledFiles.filter(
      (path) =>
        !OWN_TIMING.includes(path) && new RegExp(`@keyframes [a-z-]*${name}\\b`).test(read(path)),
    );

    expect(defining).toEqual(["src/styles/base.css"]);
  });

  it("times every transition and animation by token", () => {
    const raw = styledFiles
      .filter((path) => !OWN_TIMING.includes(path))
      .flatMap((path) =>
        [...read(path).matchAll(/^\s*(?:transition|animation)[a-z-]*:\s*([^;]+);/gm)]
          .filter((m) => /(^|[\s,])[\d.]+m?s\b/.test(m[1] ?? ""))
          .map((m) => `${path}: ${m[1]}`),
      );

    expect(raw).toEqual([]);
  });
});
