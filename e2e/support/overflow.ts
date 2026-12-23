import { expect, type Page } from "@playwright/test";

/**
 * Fails, naming them, when the page scrolls sideways or an element reaches past the viewport.
 * Reads once: first assert that the screen has settled. `cropped` names elements a parent clips.
 */
export async function expectNoSidewaysOverflow(
  page: Page,
  size: string,
  cropped?: string,
): Promise<void> {
  const overflow = await page.evaluate((allowed) => {
    const root = document.documentElement;
    const past = [...document.querySelectorAll("body *")].filter(
      (element) =>
        element.getBoundingClientRect().right > root.clientWidth + 0.5 &&
        (allowed === null || !element.matches(allowed)),
    );
    return {
      scrolls: root.scrollWidth > root.clientWidth,
      past: past.map((element) => `${element.tagName} ${element.textContent.slice(0, 80)}`),
    };
  }, cropped ?? null);
  expect(overflow, size).toEqual({ scrolls: false, past: [] });
}
