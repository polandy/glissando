import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { env } from "node:process";

const OUT = env.UX_TOUR_OUT ?? new URL("../../scripts/ux-tour/shots/", import.meta.url).pathname;
const THEMES = ["light", "dark"] as const;

/** The first tour's matrix: `shoot: false` widths are only checked for sideways scrolling. */
const SIZES = [
  { width: 320, height: 640, shoot: true, checkScroll: true },
  { width: 390, height: 844, shoot: true, checkScroll: false },
  { width: 412, height: 915, shoot: false, checkScroll: true },
  { width: 820, height: 1180, shoot: true, checkScroll: false },
  { width: 1280, height: 800, shoot: true, checkScroll: false },
];

/** Waits until fonts and pictures are in, so a shot never shows a half-loaded screen. */
async function settled(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForFunction(() =>
    [...document.images].every((image) => image.complete || image.loading === "lazy"),
  );
}

/** Takes `<flow>-<name>-<width>-<theme>.png` of the screen as it is, in every size and theme. */
export async function tourShot(page: Page, flow: string, name: string): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  await test.step(`${flow} / ${name}`, async () => {
    for (const colorScheme of THEMES) {
      await page.emulateMedia({ colorScheme });
      for (const size of SIZES) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await settled(page);
        if (size.checkScroll) {
          const [scroll, client] = await page.evaluate(() => [
            document.documentElement.scrollWidth,
            document.documentElement.clientWidth,
          ]);
          expect
            .soft(
              scroll,
              `${flow} / ${name} (${String(size.width)}, ${colorScheme}) scrolls sideways`,
            )
            .toBeLessThanOrEqual(client);
        }
        if (!size.shoot) continue;
        const file = `${flow}-${name}-${String(size.width)}-${colorScheme}.png`;
        await page.screenshot({ path: `${OUT}/${file}`, animations: "disabled" });
      }
    }
  });
}
