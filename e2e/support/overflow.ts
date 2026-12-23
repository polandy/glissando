import { expect, type Page } from "@playwright/test";

/** Fails, naming them, when the page scrolls sideways or an element reaches past the viewport. */
export async function expectNoSidewaysOverflow(page: Page, size: string): Promise<void> {
  const overflow = await page.evaluate(async () => {
    // Resize observers run within a rendered frame, so two frames let measured boxes follow.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const root = document.documentElement;
    const past = [...document.querySelectorAll("body *")].filter(
      (element) => element.getBoundingClientRect().right > root.clientWidth + 0.5,
    );
    return {
      scrolls: root.scrollWidth > root.clientWidth,
      past: past.map((element) => `${element.tagName} ${element.textContent.slice(0, 80)}`),
    };
  });
  expect(overflow, size).toEqual({ scrolls: false, past: [] });
}
