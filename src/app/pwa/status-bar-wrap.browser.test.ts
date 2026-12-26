import { afterEach, describe, expect, it } from "vitest";
import "../../styles/tokens.css";
import "../../styles/base.css";
import type { StatusBarAction, StatusBarView } from "../../pwa/status-bar-view";
import { createTranslator } from "../i18n/translator";
import { mountWithTranslator } from "../testing/mount-with-translator";
import StatusBar from "./StatusBar.svelte";

let destroy = () => {};
afterEach(() => {
  destroy();
  document.documentElement.removeAttribute("style");
});

/** The words laid out over more than one line; a break after a hyphen is a regular one. */
function brokenWords(text: Element): string[] {
  const broken: string[] = [];
  const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    for (const match of (node.textContent ?? "").matchAll(/[^\s-]+-?/g)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      if (range.getClientRects().length > 1) {
        broken.push(match[0]);
      }
    }
  }
  return broken;
}

// The guide hint has the longer label, so it leaves the status text the least room.
const HINT: StatusBarAction = { kind: "installGuide", guide: "mac-safari", dismissible: true };

const STATUSES = ["offline", "noConnection", "insecure", "updateReady", "updateHeld"] as const;
const LARGE_TEXT = "20px";

async function mountAt(
  width: number,
  status: StatusBarView["status"],
  language: "de" | "en",
): Promise<{ target: HTMLElement; text: Element; hint: Element }> {
  const view: StatusBarView = { status, action: HINT };
  const mounted = mountWithTranslator(
    StatusBar,
    { view, onAction: () => {}, onDismissHint: () => {} },
    { current: createTranslator(language) },
  );
  destroy = mounted.destroy;
  mounted.target.style.containerType = "inline-size";
  mounted.target.style.width = `${width}px`;
  await document.fonts.ready;

  const text = mounted.target.querySelector("footer")?.firstElementChild;
  const hint = text?.nextElementSibling;
  if (!text || !hint) {
    throw new Error("no status text or hint");
  }
  expect(text.textContent.trim()).not.toBe("");
  return { target: mounted.target, text, hint };
}

describe("StatusBar beside the install hint", () => {
  it.each(STATUSES)(
    "gives the hint its own line, on the right, rather than squeeze the German %s text",
    async (status) => {
      const { target, text, hint } = await mountAt(320, status, "de");

      const bar = target.getBoundingClientRect();
      const textBox = text.getBoundingClientRect();
      const hintBox = hint.getBoundingClientRect();
      expect(hintBox.top).toBeGreaterThanOrEqual(textBox.bottom);
      expect(bar.right - hintBox.right).toBeLessThan(textBox.left - bar.left);
    },
  );

  it("keeps the hint beside the status text where there is room for both", async () => {
    const { text, hint } = await mountAt(400, "offline", "en");

    expect(hint.getBoundingClientRect().top).toBeLessThan(text.getBoundingClientRect().bottom);
  });

  it.each(STATUSES.flatMap((status) => (["de", "en"] as const).map((lang) => ({ status, lang }))))(
    "breaks no word at 320 px with large text ($status, $lang)",
    async ({ status, lang }) => {
      document.documentElement.style.setProperty("--gl-size-meta", LARGE_TEXT);
      document.documentElement.style.setProperty("--gl-size-body", LARGE_TEXT);

      const { text } = await mountAt(320, status, lang);

      const narrow = text.querySelector(".narrow");
      if (narrow === null) {
        throw new Error("no narrow status text");
      }
      expect(brokenWords(narrow)).toEqual([]);
    },
  );
});
