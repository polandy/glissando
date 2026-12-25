import { expect, test } from "@playwright/test";
import { createSlideshowWithMusic, editsStored, GERMAN_BROWSER } from "./support/app";
import { openApp } from "./support/browser";
import { clickTrackWav } from "./support/media";
import { expectNoSidewaysOverflow } from "./support/overflow";

test.use(GERMAN_BROWSER);

const TRACK_BPM = 120;

test("E2E-079 picking Calm says its picture times, transitions and motion in one sentence, and leaving it by another transition keeps an undo", async ({
  page,
}) => {
  const calmRow = page.getByRole("button", { name: /^Stimmung Ruhig/ });
  const transitionsRow = page.getByRole("button", {
    name: "Übergänge Überblenden, lang nach Stimmung",
  });
  const sheet = page.getByRole("dialog", { name: "Stimmung" });
  const customTile = sheet.getByRole("radio", { name: "Keine Stimmung" });
  const calmTile = sheet.getByRole("radio", { name: "Ruhig" });
  const sentence = sheet.getByRole("status");
  // 20 s of music for three pictures: Calm's 8 s and the fill's share both come to 6.7 s.
  const beat = "Die Wechsel fallen auf den Beat der Musik.";
  const calmSentence = `Jedes Bild bleibt etwa 6,7 s. Weiche Überblendungen, sanfte Bewegung. ${beat}`;

  await openApp(page);
  await createSlideshowWithMusic(page, clickTrackWav("Takt.wav", 20, TRACK_BPM));
  // A new slideshow starts on Calm (ADR-0050).
  await expect(calmRow).toBeVisible();
  // The Transitions row lives behind the Fine settings fold (ADR-0048).
  await page.getByRole("button", { name: "Weitere Einstellungen" }).click();

  await calmRow.click();
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("radio")).toHaveCount(3);
  await expect(calmTile).toHaveAttribute("aria-checked", "true");
  // The live preview plays at once; the beat sentence comes once the tempo is found.
  await expect(sheet.getByTestId("mood-preview-stage")).toBeVisible();
  await expect(sentence).toHaveText(calmSentence);
  for (const [width, height] of [
    [360, 800],
    [390, 844],
    [1194, 834],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expectNoSidewaysOverflow(page, `${width}×${height}`);
  }

  await customTile.click();
  await expect(customTile).toHaveAttribute("aria-checked", "true");
  await expect(sentence).toHaveText(
    `Jedes Bild bleibt etwa 5 s. Zwischen den Bildern: Überblenden. Bewegung: Automatisch. ${beat}`,
  );

  await calmTile.click();
  await expect(calmTile).toHaveAttribute("aria-checked", "true");
  await expect(sentence).toHaveText(calmSentence);
  await sheet.getByRole("button", { name: "Fertig" }).click();
  await expect(sheet).toBeHidden();

  await expect(calmRow).toBeVisible();
  await expect(transitionsRow).toBeVisible();

  await transitionsRow.click();
  const transitionsSheet = page.getByRole("dialog", { name: "Übergänge der Diashow" });
  const pushTile = transitionsSheet.getByRole("radio", { name: "Schieben" });
  await expect(transitionsSheet).toBeVisible();
  await pushTile.click();
  await expect(pushTile).toHaveAttribute("aria-checked", "true");
  await transitionsSheet.getByRole("button", { name: "Fertig" }).click();
  await expect(transitionsSheet).toBeHidden();

  const toast = page.getByRole("status").filter({ hasText: "Keine Stimmung ist an" });
  await expect(toast).toBeVisible();
  await toast.getByRole("button", { name: "Rückgängig" }).click();
  await expect(calmRow).toBeVisible();
  await editsStored(page);

  await page.reload();
  await expect(calmRow).toBeVisible();
});

test("E2E-187 a transition and a motion chosen in the Mood sheet are stored and survive a reload", async ({
  page,
}) => {
  const moodRow = page.getByRole("button", { name: /^Stimmung / });
  const sheet = page.getByRole("dialog", { name: "Stimmung" });
  const fold = sheet.getByRole("button", { name: /^Übergänge und Bewegung/ });
  const push = sheet.getByRole("radio", { name: "Schieben", exact: true });
  const strong = sheet.getByRole("radio", { name: "Kräftig", exact: true });
  const toast = sheet.getByRole("status").filter({ hasText: "Keine Stimmung ist an" });

  await openApp(page);
  await createSlideshowWithMusic(page, clickTrackWav("Takt.wav", 20, TRACK_BPM));
  await moodRow.click();
  await expect(fold).toContainText("Überblenden · Sanft");
  await page.evaluate(() => {
    const log: string[] = [];
    (window as any).__log = log;
    const name = (e: any) => `${e?.tagName}.${e?.getAttribute?.("class")?.split(" ")[0]}:${(e?.textContent ?? "").trim().slice(0, 14)}`;
    const at = () => Math.round(performance.now());
    for (const type of ["pointerdown", "mousedown", "pointerup", "click", "scroll", "transitionend"]) {
      document.addEventListener(type, (e: any) => {
        const chip = [...document.querySelectorAll('[role="radio"]')].find((c) => c.textContent?.trim() === "Schieben");
        const r = chip?.getBoundingClientRect();
        log.push(`${at()} ${type} ${name(e.target)} ${Math.round(e.clientX ?? -1)},${Math.round(e.clientY ?? -1)} chip=${Math.round(r?.x ?? -1)},${Math.round(r?.y ?? -1)}`);
      }, true);
    }
  });
  await fold.click();
  // The opened fold scrolls itself into view; a tap before that lands beside its chip.
  await expect(sheet.getByRole("button", { name: "Zurück auf Automatisch" })).toBeInViewport({
    ratio: 0.99,
  });

  await push.click();
  await expect(toast).toBeVisible().catch(async (error) => {
    console.log("PAGELOG\n" + (await page.evaluate(() => (window as any).__log.join("\n"))));
    throw error;
  });
  await expect(sheet.getByRole("radio", { name: "Keine Stimmung" })).toBeChecked();
  await strong.click();
  await expect(fold).toContainText("Schieben · Kräftig");
  for (const [width, height] of [
    [320, 640],
    [360, 800],
    [390, 844],
    [412, 915],
    [1194, 834],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await expectNoSidewaysOverflow(page, `${width}×${height} ${colorScheme}`);
    }
  }
  await sheet.getByRole("button", { name: "Fertig" }).click();
  await editsStored(page);

  await page.reload();
  await moodRow.click();
  await expect(fold).toContainText("Schieben · Kräftig");
  await fold.click();
  await expect(push).toBeChecked();
  await expect(strong).toBeChecked();
});
