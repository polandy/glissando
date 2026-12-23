import { afterEach, describe, expect, it } from "vitest";
import { createTranslator } from "../i18n/translator";
import { mountWithTranslator } from "../testing/mount-with-translator";
import FocusSearchIndicator from "./FocusSearchIndicator.svelte";

let destroy = () => {};
afterEach(() => destroy());

/** The text that takes room on screen. */
function visibleText(root: HTMLElement): string {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let text = "";
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(node);
    if (range.getBoundingClientRect().width > 0) {
      text += node.textContent?.trim() ?? "";
    }
  }
  return text;
}

describe("FocusSearchIndicator", () => {
  it("says how many pictures it looked at and draws the progress line", () => {
    const mounted = mountWithTranslator(
      FocusSearchIndicator,
      { search: { done: 12, total: 40, again: false }, besideExport: false },
      { current: createTranslator("en") },
    );
    destroy = mounted.destroy;

    // A progress bar, not a live status: it changes with every picture, and the toast is the status.
    const bar = mounted.target.querySelector('[role="progressbar"]');
    expect(bar?.textContent).toContain("Looking for subjects · 12 of 40");
    expect(bar?.getAttribute("aria-valuenow")).toBe("12");
    expect(bar?.getAttribute("aria-valuemax")).toBe("40");
    expect(mounted.target.querySelector('[role="status"]')).toBeNull();
    expect(mounted.target.querySelector<HTMLElement>(".line")?.style.width).toBe("30%");
  });

  it("says it is looking again when every slideshow searched had a focus already", () => {
    const mounted = mountWithTranslator(FocusSearchIndicator, {
      search: { done: 1, total: 4, again: true },
      besideExport: false,
    });
    destroy = mounted.destroy;

    expect(mounted.target.querySelector('[role="progressbar"]')?.textContent).toContain(
      "Motive werden erneut gesucht · 1 von 4",
    );
  });

  it.each([
    { besideExport: true, raised: true },
    { besideExport: false, raised: false },
  ])("lifts its line above the export's: $raised beside an export", ({ besideExport, raised }) => {
    const mounted = mountWithTranslator(FocusSearchIndicator, {
      search: { done: 1, total: 4, again: false },
      besideExport,
    });
    destroy = mounted.destroy;

    const line = mounted.target.querySelector(".line");
    expect(line).not.toBeNull();
    expect(line?.classList.contains("raised")).toBe(raised);
  });

  it.each([412, 320])(
    "shows only the ring and the progress line in a phone-wide container, with the count in the progress bar's value text (%i px)",
    (width) => {
      const mounted = mountWithTranslator(FocusSearchIndicator, {
        search: { done: 5, total: 30, again: false },
        besideExport: false,
      });
      destroy = mounted.destroy;
      const host = mounted.target;
      // A flex row, as the header bar is: the indicator takes its own width.
      host.style.cssText = `display: flex; container-type: inline-size; width: ${width}px`;

      const bar = host.querySelector<HTMLElement>('[role="progressbar"]');
      expect(host.querySelector(".progress-ring")?.getBoundingClientRect().width).toBeGreaterThan(
        0,
      );
      expect(host.querySelector(".line")?.getBoundingClientRect().width).toBeGreaterThan(0);
      expect(bar?.getBoundingClientRect().width).toBeLessThanOrEqual(44);
      expect(visibleText(host)).toBe("");
      expect(bar?.getAttribute("aria-label")).toBe("Motive werden gesucht");
      expect(bar?.getAttribute("aria-valuetext")).toBe("5 von 30");
      expect(bar?.getAttribute("aria-valuenow")).toBe("5");
      expect(bar?.getAttribute("aria-valuemin")).toBe("0");
      expect(bar?.getAttribute("aria-valuemax")).toBe("30");
    },
  );
});
