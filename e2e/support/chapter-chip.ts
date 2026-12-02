import type { Locator, Page } from "@playwright/test";

const CHAPTER_CHIP_TESTID = "chapter-chip";

/** By the chip's own text, since an edited title changes its accessible name; else every chip. */
export function chapterChip(page: Page, text?: string): Locator {
  const chips = page.getByTestId(CHAPTER_CHIP_TESTID);
  return text === undefined ? chips : chips.filter({ hasText: text });
}

/** The tile right after the chapter chip containing `text`: a chapter precedes its anchor. */
export function tileAfterChapter(page: Page, text: string): Locator {
  return page
    .getByRole("list", { name: "Bilder" })
    .locator(`li:has([data-testid="${CHAPTER_CHIP_TESTID}"]:has-text("${text}")) + li`);
}
