import { expect, type Page } from "@playwright/test";

declare global {
  interface Window {
    measuringGate?: { release(): void };
  }
}

/** Holds back every analysis request to the music worker until `releaseMeasuring`; before `openApp`. */
export async function holdMeasuring(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    const held: (() => void)[] = [];
    let open = false;
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      const message = args[0];
      const send = () => Reflect.apply(post, this, args);
      const analysis = typeof message === "object" && message !== null && "channels" in message;
      if (analysis && !open) held.push(send);
      else send();
    };
    window.measuringGate = {
      release: () => {
        open = true;
        for (const send of held.splice(0)) send();
      },
    };
  });
}

export async function releaseMeasuring(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (window.measuringGate === undefined) throw new Error("holdMeasuring was not called");
    window.measuringGate.release();
  });
}

/** The songs' loudness is known: every row's badge is there and none still says it is measured. */
export async function expectSongsMeasured(page: Page, songs: number): Promise<void> {
  const badges = page.getByRole("list", { name: "Songs" }).getByTestId("volume-badge");
  await expect(badges).toHaveCount(songs);
  await expect(badges.filter({ hasText: "Wird gemessen…" })).toHaveCount(0);
}
