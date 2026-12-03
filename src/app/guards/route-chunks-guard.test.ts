import { describe, expect, it } from "vitest";

const SOURCES = import.meta.glob<string>("../../**/*.{ts,svelte}", {
  eager: true,
  query: "?raw",
  import: "default",
});

/** Loaded on demand at a route or sheet boundary, so they stay out of the start chunk. */
const LAZY_COMPONENTS = [
  "PictureEditorRoute.svelte",
  "MusicEditorRoute.svelte",
  "ImmichIntakeRoute.svelte",
  "VideoExportSheet.svelte",
];

describe("route chunks", () => {
  it.each(LAZY_COMPONENTS)("%s is only ever imported dynamically", (component) => {
    const staticImport = new RegExp(`^\\s*import\\s[^;]*from\\s+"[^"]*/${component}"`, "m");
    const importers = Object.entries(SOURCES)
      .filter(([path]) => !/\.test\.|-harness\./.test(path) && !path.includes("/testing/"))
      .filter(([, text]) => staticImport.test(text))
      .map(([path]) => path);

    expect(importers).toEqual([]);
  });
});
