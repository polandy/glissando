import type { Page } from "@playwright/test";
import { resolveSampleMusicConfig } from "../../build/sample-music-config";

const SAMPLE_MUSIC_BASE_URL = resolveSampleMusicConfig({ env: {} }).baseUrl;

export interface OpenAppOptions {
  /** The spec routes the sample-music address itself; else every request to it fails. */
  readonly ownSampleMusicRoute?: boolean;
}

/** Grants storage (else a dialog), refuses fullscreen (Esc); `path` may carry a `#frame=` link. */
export async function openApp(
  page: Page,
  path = "/",
  { ownSampleMusicRoute = false }: OpenAppOptions = {},
): Promise<void> {
  // Without it, a suggested song would be fetched over the network and stored in each slideshow.
  if (!ownSampleMusicRoute) {
    await page.route(`${SAMPLE_MUSIC_BASE_URL}**`, (route) => route.abort());
  }
  await page.addInitScript(() => {
    StorageManager.prototype.persisted = () => Promise.resolve(true);
    Element.prototype.requestFullscreen = () =>
      Promise.reject(new TypeError("fullscreen is refused in the e2e browser"));
  });
  await page.goto(path);
}
