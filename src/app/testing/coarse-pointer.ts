import { commands } from "vitest/browser";

declare module "vitest/browser" {
  interface BrowserCommands {
    /** Makes the page a touch device (Chromium only), so `(pointer: coarse)` matches. */
    setCoarsePointer: (coarse: boolean) => Promise<void>;
  }
}

/** True when the page's primary pointer is coarse, as the CSS sees it. */
export const pointerIsCoarse = () => matchMedia("(pointer: coarse)").matches;

/** Returns once the media query matches, which the renderer applies a moment after acking. */
export async function emulateCoarsePointer(coarse: boolean): Promise<void> {
  const query = matchMedia("(pointer: coarse)");
  const followed = new Promise<void>((resolve) => {
    const settle = (): void => {
      if (query.matches === coarse) {
        query.removeEventListener("change", settle);
        resolve();
      }
    };
    query.addEventListener("change", settle);
    settle();
  });
  await commands.setCoarsePointer(coarse);
  await followed;
}
