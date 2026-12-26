import { expect, type Page } from "@playwright/test";
import { startFromFiles } from "./creation-steps";
import { holdBlobReads } from "./hold-blob-reads";
import type { TestFile } from "./media";

/**
 * Creates a slideshow of `files`, of which all after the first `storedFirst` are held. Ends on the
 * slideshow's screen and returns the release of the held ones.
 */
export async function createWhileImporting(
  page: Page,
  files: readonly TestFile[],
  storedFirst: number,
): Promise<() => Promise<void>> {
  const heldNames = files.slice(storedFirst).map(({ name }) => name);
  const releaseImport = await holdBlobReads(page, heldNames);
  await startFromFiles(page, [...files]);
  await expect(
    page.getByText(`Deine Bilder kommen herein · ${storedFirst} von ${files.length}`),
  ).toBeVisible();
  return releaseImport;
}
