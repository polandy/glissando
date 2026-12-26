import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { moodPreviewPortsFixture } from "./slideshow/mood-preview-ports-fixture";
import { buttonNamed, details, mountScreen, unmountScreen } from "./slideshow-screen-harness";

afterEach(async () => {
  unmountScreen();
  document.documentElement.removeAttribute("data-theme");
  await page.viewport(414, 896);
});

const text = (within: Element) => within.textContent?.replace(/\s+/g, " ").trim() ?? "";

function row(): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find((button) =>
    text(button).startsWith("Bilddauer"),
  );
  if (found === undefined) throw new Error("no picture length row");
  return found;
}

const moodTile = () => page.getByRole("button", { name: /^Stimmung/ }).element() as HTMLElement;
const slider = () => page.getByRole("slider", { name: "Bilddauer" }).element();
const lengthSection = () => page.getByRole("region", { name: "Bilddauer" }).element();
const sheet = () => document.querySelector<HTMLDialogElement>("dialog[open]");

function openedSheet(): HTMLDialogElement {
  const found = sheet();
  if (found === null) throw new Error("no sheet is open");
  return found;
}

function press(button: HTMLElement): void {
  button.click();
  flushSync();
}

describe("SlideshowScreen, the picture length row", () => {
  it("shows Bilddauer with its value above Weitere Einstellungen while the fold is closed", () => {
    mountScreen();

    const fold = page.getByRole("button", { name: "Weitere Einstellungen" }).element();
    expect(fold.getAttribute("aria-expanded")).toBe("false");
    expect(text(row())).toBe("Bilddauer Etwa 5 s je Bild");
    expect(row().compareDocumentPosition(fold) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      moodTile().compareDocumentPosition(row()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows the mood's length and says on average under the energy switch", () => {
    mountScreen(details(["a"], { mood: "lively", energyPacing: true }));

    expect(text(row())).toBe("Bilddauer Im Schnitt 3 s je Bild");
  });

  it("the row opens the Mood sheet with the focus on the slider", async () => {
    await page.viewport(390, 640);
    mountScreen();

    press(row());

    expect(sheet()?.open).toBe(true);
    expect(document.activeElement).toBe(slider());
    const box = lengthSection().getBoundingClientRect();
    const view = openedSheet().getBoundingClientRect();
    expect(box.top).toBeGreaterThanOrEqual(view.top);
    expect(box.bottom).toBeLessThanOrEqual(view.bottom);
    expect(getComputedStyle(lengthSection()).animationName).not.toBe("none");
  });

  it("the tile opens the same sheet at its top", async () => {
    await page.viewport(390, 640);
    mountScreen();

    press(moodTile());

    expect(sheet()?.scrollTop).toBe(0);
    expect(document.activeElement?.getAttribute("role")).toBe("radio");
    expect(getComputedStyle(lengthSection()).animationName).toBe("none");
  });

  it("closing returns the focus to the row", () => {
    mountScreen();
    press(row());

    press(buttonNamed("Fertig"));

    expect(sheet()).toBeNull();
    expect(document.activeElement).toBe(row());
  });

  it("the value follows a changed length", () => {
    const { props } = mountScreen();
    expect(text(row())).toBe("Bilddauer Etwa 5 s je Bild");

    props.moodPreviewPorts = moodPreviewPortsFixture({
      secondsPerPicture: 8,
      pictureLength: "seconds",
    });
    flushSync();

    expect(text(row())).toBe("Bilddauer Etwa 8 s je Bild");
  });

  it.each([320, 412, 744, 1280])(
    "does not scroll sideways at %i px, light and dark",
    async (width) => {
      await page.viewport(width, 800);
      mountScreen(details(["a", "b", "c"], { energyPacing: true }));

      for (const theme of ["light", "dark"]) {
        document.documentElement.setAttribute("data-theme", theme);
        const root = document.documentElement;
        expect(root.scrollWidth, theme).toBeLessThanOrEqual(root.clientWidth);
        expect(row().getBoundingClientRect().right, theme).toBeLessThanOrEqual(root.clientWidth);
      }
    },
  );
});
