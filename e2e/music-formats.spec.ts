// Spec: docs/dev/library/MUSIC.md
import { expect, test } from "@playwright/test";
import {
  chooseSongFiles,
  closeAddSongDialog,
  openAddSongDialog,
  openMusicEditorAddSongDialog,
} from "./support/add-songs";
import { picturesTakenOn } from "./support/app";
import { createFromFiles } from "./support/creation-steps";
import { openApp } from "./support/browser";
import { textFile, toneTrack } from "./support/media";
import { expectNoSidewaysOverflow } from "./support/overflow";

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
  await createFromFiles(page, await picturesTakenOn(page, ["2025-07-12", "2025-07-14"]), "en");

  const dialog = await openMusicEditorAddSongDialog(page, "en");
  await chooseSongFiles(page, dialog, [textFile("Concert.mp3")], "en");
  await closeAddSongDialog(dialog, "en");
  const songRows = page.getByRole("list", { name: "Songs" }).getByRole("listitem");
  await expect(songRows).toHaveText(/Concert\.mp3\s*This file can't be used/);
  // The song list and the picture length fit the phone's width.
  await expectNoSidewaysOverflow(page, "the music editor with an unusable file");

  await page.getByRole("button", { name: "Remove Concert.mp3" }).click();
  await expect(page.getByText("No music yet")).toBeVisible();
  await expect(songRows).toHaveCount(0);

  await openAddSongDialog(page, "en");
  await chooseSongFiles(page, dialog, [toneTrack("Evening Walk.m4a", "alac.m4a")], "en");
  await closeAddSongDialog(dialog, "en");
  await expect(
    page.getByRole("button", { name: "Move Evening Walk.flac", exact: true }),
  ).toBeVisible();
  await expect(songRows.filter({ hasText: "Evening Walk" })).toHaveCount(1);
  await expectNoSidewaysOverflow(page, "the music editor with the converted song");
});
