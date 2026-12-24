// Spec: docs/dev/library/MUSIC.md
import { expect, test } from "@playwright/test";
import { chooseFiles, definitionOf, picturesTakenOn } from "./support/app";
import { openMusicStep, createFromMusicStep } from "./support/creation-steps";
import { openApp } from "./support/browser";
import { textFile, toneTrack } from "./support/media";

// English, whose longer "Without music" title once widened the phone layout.
test.use({ locale: "en-GB" });

const PHONE = { width: 390, height: 844 };

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test("E2E-038 music a browser cannot play becomes a FLAC copy; an unreadable file is marked unusable", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await openMusicStep(page, await picturesTakenOn(page, ["2025-07-12", "2025-07-14"]), "en");

  await chooseFiles(page, page.getByRole("button", { name: "Choose files" }), [
    textFile("Concert.mp3"),
  ]);
  const songs = page.getByRole("list", { name: "Songs" });
  await expect(songs.getByRole("listitem")).toHaveText(/Concert\.mp3\s*This file can't be used/);
  await expect(page.getByRole("button", { name: "Create without music" })).toBeEnabled();
  // The song list and the seconds panel fit the phone's width.
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);

  await page.getByRole("button", { name: "Remove Concert.mp3" }).click();
  await chooseFiles(page, page.getByRole("button", { name: "Choose files" }), [
    toneTrack("Evening Walk.m4a", "alac.m4a"),
  ]);
  await expect(page.getByText("Converted from Apple Lossless on this device")).toBeVisible();
  await expect(page.getByText("Evening Walk.m4a", { exact: true })).toBeVisible();
  await expect(page.getByText(/· FLAC$/)).toBeVisible();
  await expect(songs.getByRole("listitem")).toHaveCount(1);
  await expect(definitionOf(page, "Pictures")).toHaveText("2");

  await createFromMusicStep(page, "en");
});
