// Spec: docs/dev/app/MUSIC_EDITOR.md
import { showMusicDetails } from "./support/switch";
import { expect, test, type Page } from "@playwright/test";
import {
  createSlideshow,
  createSlideshowWithMusic,
  editsStored,
  GERMAN_BROWSER,
} from "./support/app";
import { openApp } from "./support/browser";
import { clickTrackWav } from "./support/media";
import { expectNoSidewaysOverflow } from "./support/overflow";

test.use(GERMAN_BROWSER);

const SIZES = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1194, height: 834 },
] as const;

const lengthRow = (page: Page) => page.getByRole("button", { name: /^Bilddauer/ });
const moodSheet = (page: Page) => page.getByRole("dialog", { name: "Stimmung" });
const slider = (page: Page) => moodSheet(page).getByRole("slider", { name: "Bilddauer" });

test("E2E-040 with music the pictures keep the mood's length on the beat until the Mood sheet, opened from the music editor, sets its own, or fills the music", async ({
  page,
}) => {
  const track = clickTrackWav("Takt.wav", 60, 120);
  const fill = moodSheet(page).getByRole("radio", { name: "Musik füllen" });
  const done = moodSheet(page).getByRole("button", { name: "Fertig" });
  await openApp(page);
  await createSlideshowWithMusic(page, track, { days: ["2025-07-12", "2025-07-14", "2025-07-20"] });

  await page.getByRole("button", { name: /^Musik Takt\.wav/ }).click();
  await showMusicDetails(page);
  await expect(page.locator('[aria-labelledby="music-picture-changes"] .state')).toHaveText(
    "120 Schläge pro Minute",
  );
  // Calm at 120 BPM: phrases of 2 s, the four nearest its 7 s target (MOOD.md).
  await expect(lengthRow(page)).toContainText("Etwa 8 s je Bild · unter „Stimmung“ einstellen");

  await lengthRow(page).click();
  await expect(slider(page)).toBeFocused();
  await slider(page).fill("7.5");
  await expect(page.getByRole("status").filter({ hasText: "Keine Stimmung ist an" })).toBeVisible();
  await done.click();
  await expect(moodSheet(page)).toBeHidden();
  await expect(lengthRow(page)).toBeFocused();
  await expect(lengthRow(page)).toContainText("Etwa 7,5 s je Bild");
  // 3 pictures at 7,5 s are shorter than the 60 s track: the notice says it fades out.
  await expect(page.getByText("die Musik blendet am Ende aus")).toBeVisible();
  await editsStored(page);

  await lengthRow(page).click();
  await fill.click();
  await expect(fill).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(moodSheet(page)).toBeHidden();
  await expect(lengthRow(page)).toBeFocused();
  await expect(lengthRow(page)).toContainText("Etwa 20 s je Bild");
  await editsStored(page);

  await page.reload();
  await expect(lengthRow(page)).toContainText("Etwa 20 s je Bild");
});

test("E2E-085 without music the music editor's row opens the Mood sheet, which sets the picture length", async ({
  page,
}) => {
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14", "2025-07-20"]);

  await page.getByRole("button", { name: "Musik Keine Musik hinzufügen" }).click();
  await expect(page.getByText("Noch keine Musik")).toBeVisible();
  // Every new slideshow starts on Calm (ADR-0050); without music there are no beats to count.
  await expect(lengthRow(page)).toContainText("Etwa 7 s je Bild · unter „Stimmung“ einstellen");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await expect(lengthRow(page)).toBeVisible();
      await expectNoSidewaysOverflow(page, `${colorScheme} ${size.width}x${size.height}`);
    }
  }

  await lengthRow(page).click();
  await expect(slider(page)).toBeFocused();
  await slider(page).fill("7.5");
  await moodSheet(page).getByRole("button", { name: "Fertig" }).click();
  await expect(page.getByText("Noch keine Musik")).toBeVisible();
  await expect(lengthRow(page)).toBeFocused();
  await expect(lengthRow(page)).toContainText("Etwa 7,5 s je Bild");
  await editsStored(page);

  await page.reload();
  await expect(lengthRow(page)).toContainText("Etwa 7,5 s je Bild");
});

test("E2E-198 the Mood sheet's slider sets the picture length, and the slideshow's length follows", async ({
  page,
}) => {
  const play = page.getByRole("button", { name: "Abspielen" }).first();
  const sheet = page.getByRole("dialog", { name: "Stimmung" });
  const length = sheet.getByRole("region", { name: "Bilddauer" });
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14", "2025-07-20"]);
  // Read back from the store: three pictures under Calm, 7 s each (ADR-0050).
  await page.reload();
  await expect(play).toContainText("0:21");
  await page.getByRole("button", { name: /^Stimmung/ }).click();
  await expect(length).toContainText("Bilddauer etwa 7 s");
  await expect(length).toContainText(/Ganze Diashow\s*0:21/);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await expect(length.getByRole("slider", { name: "Bilddauer" })).toBeVisible();
      await expectNoSidewaysOverflow(page, `${colorScheme} ${size.width}x${size.height}`);
    }
  }

  await length.getByRole("slider", { name: "Bilddauer" }).fill("10");
  await expect(length).toContainText("Bilddauer etwa 10 s");
  await expect(length).toContainText(/Ganze Diashow\s*0:30/);
  await expect(sheet.getByRole("radio", { name: /^Keine Stimmung/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByRole("status").filter({ hasText: "Keine Stimmung ist an" })).toBeVisible();
  await editsStored(page);
  await sheet.getByRole("button", { name: "Fertig" }).click();
  await expect(play).toContainText("0:30");

  await page.reload();
  await expect(play).toContainText("0:30");
});

test("E2E-201 the row Bilddauer leads to the slider and shows the new length after Fertig", async ({
  page,
}) => {
  const row = page.getByRole("button", { name: /^Bilddauer/ });
  const sheet = page.getByRole("dialog", { name: "Stimmung" });
  const length = sheet.getByRole("region", { name: "Bilddauer" });
  const slider = length.getByRole("slider", { name: "Bilddauer" });
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14", "2025-07-20"]);
  await expect(row).toContainText("Etwa 7 s je Bild");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await expect(row).toBeVisible();
      await expectNoSidewaysOverflow(page, `${colorScheme} ${size.width}x${size.height}`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });

  await row.click();
  await expect(slider).toBeFocused();
  await expect(slider).toBeInViewport();
  // Reduced motion: the tint stands and goes without fading.
  await expect(length).toHaveCSS("animation-timing-function", /^(step-end|steps\(1\))$/);

  await slider.fill("10");
  await editsStored(page);
  await sheet.getByRole("button", { name: "Fertig" }).click();
  await expect(row).toBeFocused();
  await expect(row).toContainText("Etwa 10 s je Bild");
});
