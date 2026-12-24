import type { Locator, Page } from "@playwright/test";

/** Opens the Share sheet from the info panel's Share button. */
export async function openShare(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Teilen", exact: true }).click();
  return page.getByRole("dialog", { name: "Teilen", exact: true });
}

export type ShareRow = "link" | "video" | "page" | "file" | "tv";

const SHARE_ROW_NAMES: Record<ShareRow, RegExp> = {
  link: /^(Link schicken|Link ist an|Link ist abgelaufen)/,
  video: /^Video schicken/,
  page: /^Als Webseite speichern/,
  file: /^Ganze Diashow speichern/,
  tv: /^Auf einem Fernseher zeigen/,
};

/** Opens the Share sheet and chooses the row of one kind. */
export async function chooseShareRow(page: Page, row: ShareRow): Promise<void> {
  const chooser = await openShare(page);
  await chooser.getByRole("button", { name: SHARE_ROW_NAMES[row] }).click();
}

/** Forces a download in every engine (no save picker/share sheet): done offers "Herunterladen". */
export async function deliverByDownload(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Window.prototype, "showSaveFilePicker");
    Reflect.deleteProperty(window, "showSaveFilePicker");
    Navigator.prototype.canShare = () => false;
  });
}
