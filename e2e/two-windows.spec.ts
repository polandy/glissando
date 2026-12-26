// Spec: docs/dev/library/STORAGE_LAYOUT.md
import { expect, test, type Page } from "@playwright/test";
import { createSlideshow, editsStored, GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { expectNoSidewaysOverflow } from "./support/overflow";

test.use(GERMAN_BROWSER);

const CHANGED_ELSEWHERE =
  "In einem anderen Fenster oder auf einem anderen Gerät geändert. Hier ist die neueste Fassung.";
const SIZES = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 1194, height: 834 },
] as const;

async function rename(page: Page, title: string): Promise<void> {
  await page.getByRole("button", { name: "Titel umbenennen" }).click();
  await page.getByRole("textbox", { name: "Titel" }).fill(title);
  await page.getByRole("textbox", { name: "Titel" }).press("Enter");
}

test("E2E-207 an edit in a second tab still showing the older version is refused and keeps the first tab's change", async ({
  page,
}) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  const second = await page.context().newPage();
  await openApp(second);
  await second.getByRole("button", { name: /^Juli 2025/ }).click();
  await expect(second.getByRole("button", { name: "Titel umbenennen" })).toBeVisible();

  await rename(page, "Sommer am See");
  await expect(page.getByRole("heading", { name: "Sommer am See" })).toBeVisible();
  await editsStored(page);
  await rename(second, "Anderer Titel");

  await expect(second.getByRole("status")).toContainText(CHANGED_ELSEWHERE);
  await expect(second.getByRole("heading", { name: "Sommer am See" })).toBeVisible();
  for (const { width, height } of SIZES) {
    await second.setViewportSize({ width, height });
    await expectNoSidewaysOverflow(second, `${width}x${height}`);
  }
  await editsStored(second);
  await second.reload();
  await expect(second.getByRole("heading", { name: "Sommer am See" })).toBeVisible();
});
