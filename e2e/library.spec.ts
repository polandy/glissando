// Spec: docs/dev/app/SCREENS.md
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  createSlideshow,
  editPicture,
  expectSlideshowScreen,
  GERMAN_BROWSER,
  picturesTakenOn,
} from "./support/app";
import { openApp } from "./support/browser";
import { expectNoSidewaysOverflow } from "./support/overflow";

test.use(GERMAN_BROWSER);

const PHONE_LAYOUT_MAX_WIDTH = 720;
const HEADER_VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1194, height: 834 },
];

test("E2E-008 a created slideshow stays in the library after a reload", async ({ page }) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeVisible();
  await page.getByRole("button", { name: "Zurück" }).click();

  await expect(page.getByRole("heading", { name: "Deine Diashows" })).toBeVisible();
  await page.getByRole("button", { name: /^Juli 2025/ }).click();

  await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Bild 1, aufgenommen am 12.07.2025" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Bild 2, aufgenommen am 14.07.2025" })).toBeVisible();
});

test("E2E-097 the Bibliothek crumb takes the picture editor back to the library", async ({
  page,
}) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await editPicture(page, "Bild 1, aufgenommen am 12.07.2025");

  await page.getByRole("button", { name: "Bibliothek" }).click();

  await expect(page.getByRole("heading", { name: "Deine Diashows" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeHidden();
});

// Spec: docs/dev/app/HEADER.md
for (const colorScheme of ["light", "dark"] as const) {
  test(`E2E-167 the header never makes a screen scroll sideways, and phones show only the current crumb (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openApp(page);
    await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
    const library = page.getByRole("banner").getByRole("button", { name: "Bibliothek" });
    const current = page.getByRole("banner").locator('[aria-current="page"]');
    const back = page.getByRole("banner").getByRole("button", { name: "Zurück" });

    await editPicture(page, "Bild 1, aufgenommen am 12.07.2025");
    // The editor's preview has no size until its well is measured.
    const preview = page.getByRole("main").getByRole("img", { name: "Bild 1", exact: true });
    await expectHeaderFits(page, current, library, preview);

    await back.click();
    await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeVisible();
    const picture = page.getByRole("img", { name: "Bild 2, aufgenommen am 14.07.2025" });
    await expectHeaderFits(page, current, library, picture);

    await back.click();
    await expect(page.getByRole("heading", { name: "Deine Diashows" })).toBeVisible();
    for (const { width, height } of HEADER_VIEWPORTS) {
      await page.setViewportSize({ width, height });
      const create = page.getByRole("banner").getByRole("button", { name: "Neue Diashow" });
      await expect(create).toBeVisible();
      await expect(page.getByRole("button", { name: /^Juli 2025/ })).toBeVisible();
      await expectNoSidewaysOverflow(page, `library ${width}x${height}`);
    }
  });
}

async function expectHeaderFits(
  page: Page,
  current: Locator,
  library: Locator,
  content: Locator,
): Promise<void> {
  for (const { width, height } of HEADER_VIEWPORTS) {
    await page.setViewportSize({ width, height });
    // A fresh load, as on a phone.
    await page.reload();
    await expect(current).toBeVisible();
    await expect(content).toBeVisible();
    if (width > PHONE_LAYOUT_MAX_WIDTH) {
      await expect(library).toBeVisible();
    } else {
      await expect(library).toBeHidden();
      const cut = await current.evaluate((crumb) => crumb.scrollWidth > crumb.clientWidth);
      expect(cut, `current crumb cut at ${width}px`).toBe(false);
    }
    await expectNoSidewaysOverflow(page, `${width}x${height}`);
  }
}

test("E2E-109 a second slideshow from the same month gets its day range as a title", async ({
  page,
}) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"]);
  await page.getByRole("button", { name: "Bibliothek" }).click();

  await createSlideshow(page, ["2025-07-20", "2025-07-22"]);

  await expect(page.getByRole("heading", { name: "20.–22. Juli 2025" })).toBeVisible();
  await page.getByRole("button", { name: "Bibliothek" }).click();
  const range = page.getByRole("button", { name: /^20\.–22\. Juli 2025/ });
  await expect(range).toContainText(/Erstellt am \d{1,2}\. /);
});

async function openCardMenu(page: Page, title: string): Promise<void> {
  await page.getByRole("button", { name: `Aktionen für „${title}“` }).click();
}

test("E2E-161 a card's menu renames the slideshow without opening it", async ({ page }) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await page.getByRole("button", { name: "Bibliothek" }).click();

  await openCardMenu(page, "Juli 2025");
  await page.getByRole("menuitem", { name: "Umbenennen" }).click();
  await page.getByRole("textbox", { name: "Titel" }).fill("Lissabon");
  await page.getByRole("button", { name: "Umbenennen" }).click();

  await expect(page.getByRole("button", { name: /^Lissabon/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Deine Diashows" })).toBeVisible();
});

test("E2E-162 a card's menu duplicates the slideshow next to the original", async ({ page }) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await page.getByRole("button", { name: "Bibliothek" }).click();

  await openCardMenu(page, "Juli 2025");
  await page.getByRole("menuitem", { name: "Duplizieren" }).click();

  await expect(page.getByText("Dupliziert als „Juli 2025 Kopie“")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Juli 2025 Kopie/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Juli 2025\s(?!Kopie)/ })).toBeVisible();
});

test("E2E-163 a card's menu deletes the slideshow, and Rückgängig brings it back", async ({
  page,
}) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await page.getByRole("button", { name: "Bibliothek" }).click();

  await openCardMenu(page, "Juli 2025");
  await page.getByRole("menuitem", { name: "Löschen" }).click();

  await expect(page.getByText("Diashow gelöscht")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Juli 2025/ })).toBeHidden();
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.getByRole("button", { name: /^Juli 2025/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /^Juli 2025/ })).toBeVisible();
});

// The held page clock: ahead of anything the set-up takes, so pausing only moves it forward.
const CLOCK_START = Date.parse("2026-01-01T12:00:00Z");
const CLOCK_HOLD_AT = CLOCK_START + 60 * 60 * 1000;
const PAST_A_PLAIN_TOAST_MS = 10_000;

// Spec: docs/dev/app/LIBRARY_CARD_MENU.md
test("E2E-171 a deleted slideshow's Undo is still there after ten seconds and brings it back", async ({
  page,
}) => {
  await page.clock.install({ time: CLOCK_START });
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await page.getByRole("button", { name: "Bibliothek" }).click();
  await page.clock.pauseAt(CLOCK_HOLD_AT);
  await openCardMenu(page, "Juli 2025");
  await page.getByRole("menuitem", { name: "Löschen" }).click();
  const toast = page.getByRole("status").filter({ hasText: "Diashow gelöscht" });
  const undo = toast.getByRole("button", { name: "Rückgängig" });
  await expect(undo).toBeVisible();

  await page.clock.fastForward(PAST_A_PLAIN_TOAST_MS);

  await expect(undo).toBeVisible();
  const statusLine = page.getByRole("contentinfo");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of [
      { width: 320, height: 640 },
      { width: 412, height: 915 },
    ]) {
      const at = `${String(size.width)} ${colorScheme}`;
      await page.setViewportSize(size);
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(undo, at).toBeInViewport({ ratio: 1 });
      await expectNoSidewaysOverflow(page, at);
      await statusLine.scrollIntoViewIfNeeded();
      await expect
        .poll(async () => {
          const above = await toast.boundingBox();
          const below = await statusLine.boundingBox();
          return (above?.y ?? 0) + (above?.height ?? 0) - (below?.y ?? 0);
        }, at)
        .toBeLessThanOrEqual(0);
    }
  }
  await undo.click();
  await expect(page.getByRole("button", { name: /^Juli 2025/ })).toBeVisible();
});

// Spec: docs/dev/design-concept/LAYOUT.md
test("E2E-169 on a phone the library shows two slideshows side by side", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await openApp(page);
  const library = page.getByRole("heading", { name: "Deine Diashows" });
  const back = page.getByRole("banner").getByRole("button", { name: "Zurück" });
  await createSlideshow(page, ["2025-07-12", "2025-07-14"], 2);
  await back.click();
  await expect(library).toBeVisible();
  await createSlideshow(page, ["2025-08-02", "2025-08-04"], 2);
  await back.click();
  await expect(library).toBeVisible();
  const july = page.getByRole("main").getByRole("button", { name: /^Juli 2025/ });
  const august = page.getByRole("main").getByRole("button", { name: /^August 2025/ });

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of [
      { width: 320, height: 640 },
      { width: 412, height: 915 },
    ]) {
      await page.setViewportSize(size);
      await expect(july).toBeVisible();
      await expect(august).toBeVisible();
      const first = await july.boundingBox();
      const second = await august.boundingBox();
      expect(first?.y).toBe(second?.y);
      expect(first?.x).not.toBe(second?.x);
      await expectNoSidewaysOverflow(page, `${String(size.width)} ${colorScheme}`);
    }
  }
});

test("E2E-197 pictures dropped on the library become a slideshow", async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole("heading", { name: "Bilder rein, Diashow raus." })).toBeVisible();
  const pictures = await picturesTakenOn(page, ["2025-07-12", "2025-07-14"]);

  await page.getByRole("main").evaluate(
    (library, files) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(["x"], "carrier.jpg", { type: "image/jpeg" }));
      const items = files.map(({ name, mimeType, bytes }) => {
        const file = new File([new Uint8Array(bytes)], name, { type: mimeType });
        const entry = {
          isFile: true,
          isDirectory: false,
          file: (done: (f: File) => void) => done(file),
        };
        return { webkitGetAsEntry: () => entry };
      });
      Object.defineProperty(transfer, "items", { value: items });
      library.dispatchEvent(
        new DragEvent("drop", { dataTransfer: transfer, bubbles: true, cancelable: true }),
      );
    },
    pictures.map(({ name, mimeType, buffer }) => ({ name, mimeType, bytes: [...buffer] })),
  );

  await expectSlideshowScreen(page);
  await expect(page.getByRole("heading", { name: "Juli 2025" })).toBeVisible();
});
