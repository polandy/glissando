import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import type { ImmichBox } from "../immich/immich-view";
import { mountWithTranslator } from "../testing/mount-with-translator";
import NewSlideshowSheet from "./NewSlideshowSheet.svelte";

let destroy = () => {};
afterEach(() => {
  destroy();
  destroy = () => {};
  document.documentElement.removeAttribute("data-theme");
});

function mountSheet({
  folder = true,
  immich = { kind: "open" },
}: { folder?: boolean; immich?: ImmichBox } = {}) {
  const calls: string[] = [];
  destroy = mountWithTranslator(NewSlideshowSheet, {
    folder,
    immich,
    onDevice: () => calls.push("device"),
    onFolder: () => calls.push("folder"),
    onImmich: () => calls.push("immich"),
    onClose: () => calls.push("close"),
  }).destroy;
  return calls;
}

const sheet = () => page.getByRole("dialog", { name: "Wo sind die Bilder?" });
const row = (name: RegExp) => sheet().getByRole("button", { name });
const DEVICE = /^Auf diesem Gerät/;
const FOLDER = /^Ein Ordner auf diesem Gerät/;
const IMMICH = /^In Immich/;

describe("NewSlideshowSheet", () => {
  it("asks where the pictures are, with a row for each source that says what it does", async () => {
    const calls = mountSheet();

    await expect.element(row(DEVICE).getByText("Bilder und Videos auswählen")).toBeVisible();
    await expect
      .element(row(FOLDER).getByText("Alle Bilder darin, auch in Unterordnern"))
      .toBeVisible();
    await expect
      .element(row(IMMICH).getByText("Nach Tag, Album oder Person auswählen"))
      .toBeVisible();
    await expect
      .element(sheet().getByText("So oder so bleiben deine Bilder, wo sie sind."))
      .toBeVisible();

    for (const name of [DEVICE, FOLDER, IMMICH]) await row(name).click();
    expect(calls).toEqual(["device", "folder", "immich"]);
  });

  it("leaves out a folder and Immich where there are none", async () => {
    mountSheet({ folder: false, immich: { kind: "hidden" } });

    await expect.element(row(DEVICE)).toBeVisible();
    expect(row(FOLDER).elements()).toHaveLength(0);
    expect(row(IMMICH).elements()).toHaveLength(0);
  });

  it("disables the Immich row without a connection and says what it needs", async () => {
    const calls = mountSheet({ immich: { kind: "offline" } });

    await expect.element(row(IMMICH)).toHaveAttribute("aria-disabled", "true");
    await expect
      .element(
        row(IMMICH).getByText("Nach Tag, Album oder Person auswählen · braucht eine Verbindung"),
      )
      .toBeVisible();
    await row(IMMICH).click({ force: true });
    await row(DEVICE).click();
    expect(calls).toEqual(["device"]);
  });

  it("fits phones without scrolling sideways, in light and in dark", async () => {
    mountSheet({ immich: { kind: "offline" } });
    for (const [width, height] of [
      [320, 640],
      [412, 915],
    ] as const) {
      await page.viewport(width, height);
      for (const theme of ["light", "dark"]) {
        document.documentElement.setAttribute("data-theme", theme);
        const at = `${width} px, ${theme}`;
        const { scrollWidth, clientWidth } = document.documentElement;
        expect(scrollWidth, at).toBeLessThanOrEqual(clientWidth);
        const dialog = sheet().element();
        expect(dialog.scrollWidth, at).toBeLessThanOrEqual(dialog.clientWidth);
      }
    }
  });
});
