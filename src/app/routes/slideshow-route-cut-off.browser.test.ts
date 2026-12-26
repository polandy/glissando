import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { FocusPass } from "../../library/focus-pass";
import { FakeFocusDetector } from "../../library/testing/fake-focus-detector";
import { createStorageCutOffImports } from "../import/cut-off-imports";
import { buttonNamed, findButtonNamed } from "../testing/by-role";
import { createMemoryStorage } from "../testing/memory-storage";
import { whenRendered } from "../testing/when-rendered";
import { mountRoute, storeWithShow, unmountRoute } from "./slideshow-route-harness";
import { press } from "./testing/set-aside-route-harness";

const SIZES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
] as const;
const THEMES = ["light", "dark"] as const;
const CHOOSE_AGAIN = "Noch einmal auswählen";
const LEAVE_IT = "So lassen";

afterEach(() => {
  unmountRoute();
  document.documentElement.removeAttribute("data-theme");
});

/** The screen of "show", whose import was cut off with `missing` pictures still to come. */
async function mountCutOff(missing: number) {
  const store = await storeWithShow();
  const focusPass = new FocusPass({
    store,
    detector: new FakeFocusDetector(() => ({ kind: "none" })),
    log: () => {},
    reportError: () => {},
  });
  const cutOffImports = createStorageCutOffImports(createMemoryStorage(), (error) => {
    throw error;
  });
  const remember = () =>
    cutOffImports.remember("show", {
      expected: 2 + missing,
      arrived: 2,
      startedAt: "2026-10-08T12:00:00.000Z",
    });
  if (missing > 0) remember();
  const none = undefined;
  const mounted = mountRoute(store, focusPass, null, none, none, none, none, cutOffImports);
  await whenRendered(mounted.target, ".strip .pick");
  return { ...mounted, cutOffImports };
}

const noticeText = (target: HTMLElement) =>
  [...target.querySelectorAll('[role="status"]')]
    .map((notice) => notice.textContent.replace(/\s+/g, " ").trim())
    .join(" | ");

describe("the slideshow's screen after an import that was cut off", () => {
  it.each([
    { missing: 1, strong: "1 Bild ist nicht angekommen." },
    { missing: 12, strong: "12 Bilder sind nicht angekommen." },
  ])("says how many pictures are missing: $missing", async ({ missing, strong }) => {
    const { target } = await mountCutOff(missing);

    const text = noticeText(target);
    expect(text).toContain(
      `${strong} Der Tab wurde geschlossen, während sie hereinkamen. Was schon da ist, ist sicher.`,
    );
    expect(text).toContain("Bilder, die schon in der Diashow sind, werden übersprungen.");
  });

  it("shows the notice as soon as the start-up finds the import", async () => {
    const { target, cutOffImports } = await mountCutOff(0);
    expect(buttonNamed(target, "Bilder hinzufügen")).toBeDefined();
    expect(findButtonNamed(target, CHOOSE_AGAIN)).toBeUndefined();

    cutOffImports.remember("show", { expected: 3, arrived: 2, startedAt: "2026-10-08T12:00:00Z" });
    await whenRendered(target, '[role="status"] button');

    expect(noticeText(target)).toContain("1 Bild ist nicht angekommen.");
  });

  it("Noch einmal auswählen opens adding pictures", async () => {
    const { target, addingTo, cutOffImports } = await mountCutOff(3);

    press(target, CHOOSE_AGAIN);

    expect(addingTo).toEqual(["show"]);
    expect(cutOffImports.missingFrom("show")).toBe(3);
  });

  it("So lassen removes it, and the focus moves on", async () => {
    const { target, cutOffImports } = await mountCutOff(3);

    press(target, LEAVE_IT);

    expect(document.activeElement).toBe(buttonNamed(target, "Bilder hinzufügen"));
    expect(findButtonNamed(target, LEAVE_IT)).toBeUndefined();
    expect(cutOffImports.missingFrom("show")).toBe(0);
  });

  it("deleting the slideshow forgets it and turns off its link", async () => {
    const { target, props, cutOffImports, linksForgotten } = await mountCutOff(3);
    const deleted = Promise.withResolvers<undefined>();
    props.onDeleted = () => deleted.resolve(undefined);

    press(target, "Mehr");
    [...target.querySelectorAll<HTMLElement>('[role="menuitem"]')]
      .find((item) => item.textContent.trim().startsWith("Diashow löschen"))
      ?.click();
    await whenRendered(target, "dialog[open]");
    press(target, "Löschen");
    await deleted.promise;

    expect(cutOffImports.missingFrom("show")).toBe(0);
    expect(linksForgotten).toEqual(["show"]);
  });

  for (const theme of THEMES) {
    for (const { width, height } of SIZES) {
      it(`fits at ${width} px, ${theme}`, async () => {
        await page.viewport(width, height);
        document.documentElement.setAttribute("data-theme", theme);
        const { target } = await mountCutOff(12);

        expect(findButtonNamed(target, CHOOSE_AGAIN)).toBeDefined();
        const { scrollWidth, clientWidth } = document.documentElement;
        expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      });
    }
  }
});
