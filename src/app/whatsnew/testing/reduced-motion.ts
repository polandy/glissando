import { cdp } from "vitest/browser";

/** Asks for reduced motion as the system setting does (Chromium only); returns once the CSS sees it. */
export async function emulateReducedMotion(reduced: boolean): Promise<void> {
  const query = matchMedia("(prefers-reduced-motion: reduce)");
  const followed = new Promise<void>((resolve) => {
    const settle = (): void => {
      if (query.matches === reduced) {
        query.removeEventListener("change", settle);
        resolve();
      }
    };
    query.addEventListener("change", settle);
    settle();
  });
  await cdp().send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" }],
  });
  await followed;
}
