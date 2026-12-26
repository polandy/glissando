import { expect, type Locator, type Page } from "@playwright/test";
import { createSlideshow } from "./app";
import { openApp } from "./browser";
import { fakeGlissandoServer, type FakeGlissandoServer } from "./fake-glissando-server";
import { pictureTakenOn } from "./media";
import { openShare } from "./share";

export const COPY_NOTE = "Legt dazu erst eine Kopie auf deinem Glissando-Server ab.";

/** A slideshow of two pictures on this device, the fake Glissando server on, its link sheet open. */
export async function openDeviceLinkSheet(
  page: Page,
): Promise<{ server: FakeGlissandoServer; sheet: Locator }> {
  let jpeg: Uint8Array | null = null;
  const server = await fakeGlissandoServer(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  await openApp(page);
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;
  await createSlideshow(page, ["2019-07-02", "2019-07-03"]);
  const chooser = await openShare(page);
  const row = chooser.getByRole("button", { name: /^Link schicken/ });
  await expect(row).toContainText(COPY_NOTE);
  await row.click();
  const sheet = page.getByRole("dialog", { name: "Link schicken" });
  await expect(sheet).toContainText("Diese Diashow liegt auf diesem Gerät.");
  return { server, sheet };
}

/** Makes the link in the sheet and answers its address. */
export async function makeDeviceLink(sheet: Locator): Promise<string> {
  await sheet.getByRole("button", { name: "Link erstellen" }).click();
  const link = sheet.getByRole("status", { name: "Link" });
  await expect(link).toHaveText(/\/s\/[\w-]{22}$/);
  return (await link.textContent()) ?? "";
}
