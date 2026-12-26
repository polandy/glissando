// Spec: docs/dev/app/MUSIC_EDITOR.md
import { showMusicDetails } from "./support/switch";
import { expect, test } from "@playwright/test";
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

test("E2E-040 with music the pictures keep the mood's length on the beat until the music editor sets its own, or fills the music", async ({
  page,
}) => {
  const track = clickTrackWav("Takt.wav", 60, 120);
  const lengthSection = page.locator('section[aria-labelledby="music-picture-length"]');
  const ownSeconds = (seconds: string) =>
    lengthSection.getByRole("radio", { name: `Je etwa ${seconds}` });
  const fill = lengthSection.getByRole("radio", { name: "Musik füllen" });
  await openApp(page);
  await createSlideshowWithMusic(page, track, { days: ["2025-07-12", "2025-07-14", "2025-07-20"] });

  await page.getByRole("button", { name: /^Musik Takt\.wav/ }).click();
  await showMusicDetails(page);
  await expect(page.locator('[aria-labelledby="music-picture-changes"] .state')).toHaveText(
    "120 Schläge pro Minute",
  );
  // Calm still sets the picture length, so "Selbst festlegen" is the only control here (ADR-0045).
  await expect(lengthSection.getByRole("button", { name: "Selbst festlegen" })).toBeVisible();
  await lengthSection.getByRole("button", { name: "Selbst festlegen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Keine Stimmung ist an" })).toBeVisible();

  await expect(ownSeconds("7 s")).toHaveAttribute("aria-checked", "true");
  await lengthSection.getByRole("button", { name: "Länger" }).click();
  await expect(ownSeconds("7,5 s")).toHaveAttribute("aria-checked", "true");
  // 3 pictures at 7,5 s are shorter than the 60 s track: the notice says it fades out.
  await expect(page.getByText("die Musik blendet am Ende aus")).toBeVisible();
  await editsStored(page);

  await fill.click();
  await expect(fill).toHaveAttribute("aria-checked", "true");
  await expect(lengthSection.getByRole("button", { name: "Länger" })).toBeHidden();
  await editsStored(page);

  await page.reload();
  await expect(fill).toHaveAttribute("aria-checked", "true");
  await expect(ownSeconds("7,5 s")).toHaveAttribute("aria-checked", "false");
});

test("E2E-085 without music the music editor sets the picture length below its empty state", async ({
  page,
}) => {
  const lengthSection = page.locator('section[aria-labelledby="music-picture-length"]');
  await openApp(page);
  await createSlideshow(page, ["2025-07-12", "2025-07-14", "2025-07-20"]);

  await page.getByRole("button", { name: "Musik Keine Musik hinzufügen" }).click();
  await expect(page.getByText("Noch keine Musik")).toBeVisible();
  // Every new slideshow starts on Calm (ADR-0050); without music there are no beats to count.
  await expect(lengthSection).toContainText(
    "Die Bilddauer wird durch die Stimmung Ruhig festgelegt — ~7 s",
  );

  await lengthSection.getByRole("button", { name: "Selbst festlegen" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Keine Stimmung ist an" })).toBeVisible();
  await expect(lengthSection).toContainText("Je etwa 7 s");
  // Nothing to fill without music: the stepper alone, no choice.
  await expect(lengthSection.getByRole("radio")).toHaveCount(0);

  await lengthSection.getByRole("button", { name: "Länger" }).click();
  await expect(lengthSection).toContainText("Je etwa 7,5 s");
  await editsStored(page);

  await page.reload();
  await expect(lengthSection).toContainText("Je etwa 7,5 s");
});

const SIZES = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1194, height: 834 },
] as const;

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
