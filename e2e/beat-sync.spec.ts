// Spec: docs/dev/library/MUSIC_ANALYSIS.md
import { expect, test } from "@playwright/test";
import { createSlideshowWithMusic, editsStored, GERMAN_BROWSER } from "./support/app";
import { showMusicDetails } from "./support/switch";
import { openApp } from "./support/browser";
import { clickTrackWav } from "./support/media";

test.use(GERMAN_BROWSER);

test("E2E-039 the music editor finds the music's beat, changes the pictures on it, and keeps the choice to share it evenly", async ({
  page,
}) => {
  const section = page.locator('section[aria-labelledby="music-picture-changes"]');
  const onTheBeat = section.getByRole("radio", { name: "Im Takt" });
  const evenly = section.getByRole("radio", { name: "Gleichmäßig" });
  const info = section.getByRole("button", { name: "Über die Bildwechsel" });
  await openApp(page);
  await createSlideshowWithMusic(page, clickTrackWav("Takt.wav", 20, 120));

  await page.getByRole("button", { name: /^Musik Takt\.wav/ }).click();
  await showMusicDetails(page);
  await expect(section.getByText("120 Schläge pro Minute", { exact: true })).toBeVisible();
  await expect(onTheBeat).toHaveAttribute("aria-checked", "true");
  await info.click();
  await expect(
    section.getByText(
      "Jeder automatische Wechsel landet auf einem Schlag der Musik; ein Übergang dauert ganze Schläge.",
    ),
  ).toBeVisible();

  await evenly.click();
  await expect(evenly).toHaveAttribute("aria-checked", "true");
  await info.click();
  await expect(
    section.getByText("Jedes Bild bleibt genau 5 s, unabhängig vom Takt."),
  ).toBeVisible();
  await editsStored(page);

  await page.reload();
  await expect(section.getByText("120 Schläge pro Minute", { exact: true })).toBeVisible();
  await expect(evenly).toHaveAttribute("aria-checked", "true");
  await expect(onTheBeat).toHaveAttribute("aria-checked", "false");
});

test("E2E-154 once the music's beat is found, the play button and the library card show the same final length without ca.", async ({
  page,
}) => {
  const length = page.getByRole("button", { name: "Abspielen", exact: true }).locator(".mono");
  await openApp(page);
  await createSlideshowWithMusic(page, clickTrackWav("Takt.wav", 20, 120));
  await page.getByRole("button", { name: /^Musik Takt\.wav/ }).click();
  await showMusicDetails(page);
  await expect(
    page
      .locator('section[aria-labelledby="music-picture-changes"]')
      .getByText("120 Schläge pro Minute", { exact: true }),
  ).toBeVisible();
  await editsStored(page);
  await page.getByRole("button", { name: "Zurück", exact: true }).click();

  await expect(length).toHaveText(/^ · \d+:\d\d$/);
  const final = ((await length.textContent()) ?? "").replace(" · ", "");
  await page.getByRole("button", { name: "Bibliothek" }).click();
  const card = page.getByRole("button", { name: /^Juli 2025/ });
  await expect(card).toContainText(final);
  await expect(card).not.toContainText("ca.");
});
