// Spec: docs/dev/app/NAVIGATION.md
import { expect, test, type Page } from "@playwright/test";
import { chooseFiles, expectSlideshowScreen, GERMAN_BROWSER, picturesTakenOn } from "./support/app";
import { openApp } from "./support/browser";
import { holdBlobReads } from "./support/hold-blob-reads";
import { openSources } from "./support/creation-steps";
import { textFile } from "./support/media";
import { chooseFromSource, DEVICE_ROW } from "./support/new-slideshow";
import { expectNoSidewaysOverflow } from "./support/overflow";
import { expectCapturedDates } from "./support/picture-dates";

test.use(GERMAN_BROWSER);

const SCREEN_SIZES = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1194, height: 834 },
];

/** At every screen size, in light and in dark; assert first that the screen has settled. */
async function expectFits(page: Page): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of SCREEN_SIZES) {
      await page.setViewportSize(size);
      await expectNoSidewaysOverflow(page, `${colorScheme} ${size.width}x${size.height}`);
    }
  }
}

test("E2E-190 where files are the only source, New slideshow opens the file chooser at once, is busy until the first picture is in, and lands on the slideshow", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(HTMLInputElement.prototype, "webkitdirectory");
  });
  await openApp(page);
  const files = await picturesTakenOn(page, ["2025-07-14", "2025-07-12"]);
  const releaseImport = await holdBlobReads(page);

  await chooseFiles(page, page.getByRole("button", { name: "Neue Diashow" }), files);

  const busy = page.getByRole("button", { name: "Deine Bilder kommen herein …" });
  await expect(busy).toHaveAttribute("aria-busy", "true");
  await expect(busy).toBeDisabled();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectFits(page);

  await releaseImport();
  await expectSlideshowScreen(page);
  await expect(page.getByText("Diashow fertig · 2 Bilder")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeVisible();
  await expectCapturedDates(page, ["12.07.2025", "14.07.2025"]);
});

test("E2E-187 New slideshow asks where the pictures are, fits every screen size, and closing the question changes nothing", async ({
  page,
}) => {
  await openApp(page);
  const sheet = await openSources(page);
  await expect(sheet.getByRole("button", { name: DEVICE_ROW })).toBeVisible();
  await expectFits(page);

  await page.keyboard.press("Escape");

  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: "Neue Diashow" })).toBeEnabled();
});

test("E2E-189 a video that cannot be played is named with its reason, on the new slideshow's screen or in the library when nothing else was chosen", async ({
  page,
}) => {
  await openApp(page);
  const clip = { ...textFile("alt.mp4"), mimeType: "video/mp4" };
  const refusal = "„alt.mp4“ lässt sich auf diesem Gerät nicht abspielen.";

  await chooseFromSource(page, DEVICE_ROW, [clip]);

  const notice = page.getByRole("alert");
  await expect(notice).toContainText(refusal);
  await expect(notice).toContainText("Es wurde keine Diashow angelegt.");
  await expect(notice).not.toContainText("als Bild lesen");
  await expectFits(page);

  await chooseFromSource(page, DEVICE_ROW, [
    ...(await picturesTakenOn(page, ["2025-07-12"])),
    clip,
  ]);

  await expect(page.getByText("Diashow fertig · 1 Bild")).toBeVisible();
  const leftOut = page.getByRole("status").filter({ hasText: refusal });
  await expect(leftOut).toContainText("Das andere Bild ist drin.");
  await expectFits(page);
  await leftOut.getByRole("button", { name: "OK" }).click();
  await expect(leftOut).toHaveCount(0);
  await expectSlideshowScreen(page);
});

test("E2E-188 who leaves the library before the first picture is in stays where they went, and a toast opens the new slideshow", async ({
  page,
}) => {
  await openApp(page);
  await chooseFromSource(page, DEVICE_ROW, await picturesTakenOn(page, ["2025-07-12"]));
  await expect(page.getByText("Diashow fertig · 1 Bild")).toBeVisible();
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  const files = await picturesTakenOn(page, ["2025-08-02"]);
  const releaseImport = await holdBlobReads(page);
  await chooseFromSource(page, DEVICE_ROW, files);
  await expect(page.getByRole("button", { name: "Deine Bilder kommen herein …" })).toBeVisible();

  await page.getByRole("button", { name: /^Juli 2025/ }).click();
  await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeVisible();
  await releaseImport();

  const made = page
    .getByRole("status")
    .filter({ hasText: "Deine neue Diashow ist in der Bibliothek" });
  await expect(made).toBeVisible();
  await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeVisible();
  await made.getByRole("button", { name: "Öffnen" }).click();
  await expect(page.getByRole("heading", { name: "August 2025" })).toBeVisible();
});
