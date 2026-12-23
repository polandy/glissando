import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import HeaderWithRings from "../testing/HeaderWithRings.svelte";
import { mountWithTranslator } from "../testing/mount-with-translator";

let destroy = () => {};
afterEach(() => destroy());

/** The start screen's header at `width`, with `rings` jobs running: one search, the rest copies. */
async function mountAt(width: number, rings: number) {
  await page.viewport(width, 800);
  const mounted = mountWithTranslator(HeaderWithRings, {
    running: Array.from({ length: rings - 1 }, (_, index) => ({
      slideshowId: `s${index}`,
      title: "Sommer",
      fraction: 0.3,
    })),
    search: { done: 1, total: 4, again: false },
  });
  destroy = mounted.destroy;
  mounted.target.style.cssText = `container-type: inline-size; width: ${width}px`;
  const crumbs = mounted.target.querySelector("nav");
  const wordmark = mounted.target.querySelector(".wordmark");
  if (crumbs === null || wordmark === null) {
    throw new Error("the start screen's header has no wordmark");
  }
  return {
    spills: () => crumbs.scrollWidth > crumbs.clientWidth,
    wordmarkShown: () => wordmark.getBoundingClientRect().width > 1,
  };
}

describe("the library header with several progress rings", () => {
  it.each([
    { width: 360, rings: 3 },
    { width: 375, rings: 3 },
    { width: 360, rings: 4 },
    { width: 390, rings: 4 },
    { width: 430, rings: 5 },
    { width: 720, rings: 5 },
  ])("hides the wordmark at $width px with $rings rings", async ({ width, rings }) => {
    const header = await mountAt(width, rings);

    expect(header.wordmarkShown()).toBe(false);
    expect(header.spills()).toBe(false);
  });

  it.each([
    { width: 360, rings: 2 },
    { width: 1194, rings: 3 },
  ])("keeps the wordmark at $width px with $rings rings", async ({ width, rings }) => {
    const header = await mountAt(width, rings);

    expect(header.wordmarkShown()).toBe(true);
    expect(header.spills()).toBe(false);
  });
});
