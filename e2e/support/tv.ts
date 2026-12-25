import { expect, type Locator, type Page } from "@playwright/test";
import { openApp } from "./browser";
import { fakeGlissandoServer, type FakeGlissandoServer } from "./fake-glissando-server";
import { pictureTakenOn } from "./media";
import { createServerSlideshow } from "./server-slideshow";

export const TV_CODE_LENGTH = 4;

const SHEET_VIEWPORTS = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1194, height: 834 },
];

/** The 4-letter code the TV page shows while unpaired (`tv-parts.ts`'s `tv-code` test id). */
export function tvCode(tv: Page): Locator {
  return tv.getByTestId("tv-code");
}

/** The app with one server slideshow, its screen open. */
export async function openServerSlideshow(page: Page): Promise<FakeGlissandoServer> {
  let jpeg: Uint8Array | null = null;
  const server = await fakeGlissandoServer(page, () => {
    if (jpeg === null) throw new Error("a photo was asked for before the case made one");
    return jpeg;
  });
  await openApp(page);
  jpeg = (await pictureTakenOn(page, "photo.jpg", "2019-07-02", "#4db6ac")).buffer;
  await createServerSlideshow(page);
  return server;
}

/** A TV waiting on `/tv` beside `page`, and the code it shows. */
export async function openTvPage(
  page: Page,
  server: FakeGlissandoServer,
): Promise<{ tv: Page; code: string }> {
  const tv = await page.context().newPage();
  server.attachPage(tv);
  await tv.goto("/tv");
  await expect(tvCode(tv)).toHaveText(new RegExp(`^.{${TV_CODE_LENGTH}}$`));
  return { tv, code: (await tvCode(tv).textContent()) ?? "" };
}

/** Opens the sheet from the slideshow's cover and types `code` into it. */
export async function enterCode(phone: Page, code: string): Promise<Locator> {
  await phone.getByRole("button", { name: "Am Fernseher", exact: true }).click();
  const sheet = phone.getByRole("dialog", { name: "Auf dem Fernseher zeigen" });
  await sheet
    .getByRole("group", { name: "Code vom Fernseher" })
    .getByRole("textbox")
    .first()
    .fill(code);
  return sheet;
}

/** Neither the page nor anything in the sheet reaches past the viewport, in light and dark. */
export async function expectNoSidewaysScroll(page: Page, sheet: Locator): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const size of SHEET_VIEWPORTS) {
      await page.setViewportSize(size);
      const past = await sheet.evaluate((dialog) => {
        const width = document.documentElement.clientWidth;
        const inside = [...dialog.querySelectorAll("*")].filter(
          (element) => element.getBoundingClientRect().right > width + 0.5,
        );
        return { inside: inside.length, page: document.documentElement.scrollWidth - width };
      });
      expect(past).toEqual({ inside: 0, page: 0 });
    }
  }
}
