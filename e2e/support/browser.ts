import type { Page } from "@playwright/test";

/** Grants storage (else a dialog), refuses fullscreen (Esc); `path` may carry a `#frame=` link. */
export async function openApp(page: Page, path = "/"): Promise<void> {
  await page.addInitScript(() => {
    StorageManager.prototype.persisted = () => Promise.resolve(true);
    Element.prototype.requestFullscreen = () =>
      Promise.reject(new TypeError("fullscreen is refused in the e2e browser"));
  });
  await page.goto(path);
}
