// Spec: docs/dev/app/PICTURE_EDITOR.md
import { expect, test } from "@playwright/test";
import {
  captionField,
  createSlideshow,
  editPicture,
  editsStored,
  GERMAN_BROWSER,
} from "./support/app";
import { openApp } from "./support/browser";
import { expectNoSidewaysOverflow } from "./support/overflow";

/** The reference phone, a Pixel 9 Pro, in CSS pixels. */
const PHONE = { width: 412, height: 915 };
const WIDTH_CHECKS = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  PHONE,
  { width: 1194, height: 834 },
];

test.use({ ...GERMAN_BROWSER, viewport: PHONE });

test("E2E-094 on a phone the picture editor shows the frames or the preview, switched with Frame | Play", async ({
  page,
}) => {
  const well = page.getByTestId("frame-well");
  const preview = page.getByTestId("motion-preview");
  // Only the shown view's switch is in the accessibility tree.
  const views = page.getByRole("group", { name: "Ansicht" });
  const frameView = views.getByRole("button", { name: "Rahmen" });
  const playView = views.getByRole("button", { name: "Abspielen" });
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14", "2025-07-20"], 2);

  await page
    .getByRole("button", { name: "Bild 2, aufgenommen am 14.07.2025", exact: true })
    .click();
  await page
    .getByRole("toolbar", { name: "Auswahl" })
    .getByRole("button", { name: "Bearbeiten" })
    .click();

  await expect(well).toBeVisible();
  await expect(frameView).toHaveAttribute("aria-pressed", "true");
  await expect(preview).toBeHidden();

  await playView.click();
  await expect(preview).toBeVisible();
  await expect(playView).toHaveAttribute("aria-pressed", "true");
  await expect(well).toBeHidden();

  await frameView.click();
  await expect(well).toBeVisible();
  await expect(preview).toBeHidden();

  await page.getByRole("button", { name: "Start und Ende tauschen" }).click();
  await expect(preview).toBeVisible();
  await expect(well).toBeHidden();
});

test("E2E-178 on a phone the caption is the first field under the picture and is in view when the editor opens", async ({
  page,
}) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"]);

  await editPicture(page, "Bild 1, aufgenommen am 12.07.2025");
  await expect(captionField(page)).toBeInViewport({ ratio: 1 });
  const caption = await captionField(page).boundingBox();
  for (const later of [
    page.getByRole("slider", { name: "Bilddauer" }),
    page.getByRole("region", { name: "Bewegung" }),
  ]) {
    const box = await later.boundingBox();
    expect(caption?.y).toBeLessThan(box?.y ?? Number.NaN);
  }

  await captionField(page).fill("Abends am Steg");
  await editsStored(page);
  await page.reload();
  await expect(captionField(page)).toHaveValue("Abends am Steg");

  for (const size of WIDTH_CHECKS) {
    await page.setViewportSize(size);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expect(captionField(page)).toBeVisible();
      await expectNoSidewaysOverflow(page, `${String(size.width)} px, ${colorScheme}`);
    }
  }
});
