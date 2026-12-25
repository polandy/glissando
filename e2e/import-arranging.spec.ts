// Spec: docs/dev/app/IMPORT_WIZARD.md, While the pictures still come in
import { expect, test } from "@playwright/test";
import {
  editsStored,
  expectSlideshowScreen,
  GERMAN_BROWSER,
  picturesTakenOn,
  selectionBar,
} from "./support/app";
import { openApp } from "./support/browser";
import { capturedDates, expectCapturedDates } from "./support/picture-dates";
import { createWhileImporting } from "./support/running-import";
import { tile } from "./support/strip";

test.use(GERMAN_BROWSER);

test("E2E-072 pictures moved and shuffled on the slideshow's screen while others come in keep their order, and the others go to the end", async ({
  page,
}) => {
  await openApp(page);
  const files = await picturesTakenOn(page, [
    "2025-07-20",
    "2025-07-12",
    "2025-07-18",
    "2025-07-22",
    "2025-07-01",
  ]);
  const releaseImport = await createWhileImporting(page, files, 3);
  await expect(page.getByText("Nach Aufnahmedatum sortiert")).toBeVisible();
  await expectCapturedDates(page, ["12.07.2025", "18.07.2025", "20.07.2025"]);

  await tile(page, 1, "12.07.2025").click();
  await selectionBar(page).getByRole("button", { name: "Später" }).click();
  await expectCapturedDates(page, ["18.07.2025", "12.07.2025", "20.07.2025"]);
  await expect(page.getByText("Deine Reihenfolge")).toBeVisible();
  await selectionBar(page).getByRole("button", { name: "Fertig" }).click();

  await page.getByRole("button", { name: "Mischen", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "gemischt" })).toBeVisible();
  const shuffled = await capturedDates(page);
  expect([...shuffled].sort()).toEqual(["12.07.2025", "18.07.2025", "20.07.2025"]);

  await releaseImport();
  await expect(page.getByText("Diashow fertig · 5 Bilder")).toBeVisible();
  const finalOrder = [...shuffled, "22.07.2025", "01.07.2025"];
  await expectCapturedDates(page, finalOrder);
  await editsStored(page);

  await page.reload();
  await expectSlideshowScreen(page);
  await expectCapturedDates(page, finalOrder);
});
