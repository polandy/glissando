import "../../../styles/tokens.css";
import "../../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { mountWithTranslator } from "../../testing/mount-with-translator";
import ImportBanner from "./ImportBanner.svelte";

const SIZES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
] as const;
const THEMES = ["light", "dark"] as const;
const RUNNING = { progress: { done: 1234, count: 5678 }, storageFull: null };
const FULL = { progress: null, storageFull: 2 };

let destroy = (): void => {};

afterEach(() => {
  destroy();
  document.documentElement.removeAttribute("data-theme");
});

function mountBanner(state: typeof RUNNING | typeof FULL) {
  const calls: string[] = [];
  const mounted = mountWithTranslator(ImportBanner, {
    offer: {
      ...state,
      onStop: () => calls.push("stop"),
      onDismissStorageFull: () => calls.push("dismiss"),
    },
  });
  destroy = mounted.destroy;
  return { ...mounted, calls };
}

describe("ImportBanner", () => {
  it("counts the pictures in, says what already works and announces how far it is", async () => {
    const { target } = mountBanner({ progress: { done: 3, count: 12 }, storageFull: null });

    await expect
      .element(page.getByText("Deine Bilder kommen herein · 3 von 12"))
      .toBeInTheDocument();
    await expect
      .element(
        page.getByText(
          "Du kannst schon abspielen, sortieren und entfernen. Lass diesen Tab offen, bis alle da sind.",
        ),
      )
      .toBeInTheDocument();
    expect(target.querySelector('[role="status"]')?.textContent).toContain(
      "Bilder werden importiert",
    );
    const meter = target.querySelector<HTMLElement>(".meter i");
    const track = meter?.parentElement;
    meter?.getAnimations().forEach((animation) => animation.finish());
    expect(
      (meter?.getBoundingClientRect().width ?? 0) / (track?.getBoundingClientRect().width ?? 1),
    ).toBeCloseTo(3 / 12, 2);
  });

  it("stops the import on request", async () => {
    const { calls } = mountBanner(RUNNING);

    await page.getByRole("button", { name: "Stoppen", exact: true }).click();

    expect(calls).toEqual(["stop"]);
  });

  it("says after a full storage how many pictures are in, until dismissed", async () => {
    const { calls } = mountBanner(FULL);

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent("Nicht genug Speicherplatz. 2 Bilder sind da; der Rest fehlt.");
    await page.getByRole("button", { name: "Ausblenden" }).click();

    expect(calls).toEqual(["dismiss"]);
  });

  it.each(SIZES.flatMap((size) => THEMES.map((theme) => ({ ...size, theme }))))(
    "fits a $width px wide screen in the $theme theme",
    async ({ width, height, theme }) => {
      await page.viewport(width, height);
      document.documentElement.setAttribute("data-theme", theme);
      for (const state of [RUNNING, FULL]) {
        const { target } = mountBanner(state);
        await expect.element(page.getByRole("button")).toBeVisible();
        const root = document.documentElement;
        expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
        for (const element of target.querySelectorAll("*")) {
          expect(element.getBoundingClientRect().right).toBeLessThanOrEqual(root.clientWidth + 0.5);
        }
        destroy();
      }
    },
  );
});
