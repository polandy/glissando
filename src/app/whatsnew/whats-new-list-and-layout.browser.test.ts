import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { buttonNamed, findButtonNamed } from "../testing/by-role";
import { whenRendered } from "../testing/when-rendered";
import { mountStartScreen, startWithNews, text } from "./testing/start-with-news";

// Spec: docs/dev/app/WHATSNEW_SCREEN.md
let destroy = () => {};
afterEach(() => {
  destroy();
  destroy = () => {};
  document.documentElement.removeAttribute("data-theme");
});

function start(...args: Parameters<typeof startWithNews>) {
  const started = startWithNews(...args);
  destroy = started.destroy;
  return started;
}

describe("What's new: the full list, the words and the layout", () => {
  it("opens the full list with every skipped version and point, and stores the version", async () => {
    const { target, notice, gone, heading, seen } = start("0.1.27", "0.1.22");

    buttonNamed(notice() as HTMLElement, "See all 7").click();
    const dialog = (await whenRendered(target, "dialog")) as HTMLDialogElement;

    expect(seen()).toBe("0.1.27");
    expect([...dialog.querySelectorAll("h3")].map(text)).toEqual([
      "Glissando 0.1.27",
      "Glissando 0.1.26",
      "Glissando 0.1.24",
      "Glissando 0.1.23",
    ]);
    expect(dialog.querySelectorAll("li")).toHaveLength(7);
    expect(text(dialog.querySelector("li"))).toBe("Alpha en This is how. Slideshow · Mood");
    expect([...dialog.querySelectorAll(".badge")].map(text)).toEqual(["New", "New", "New", "New"]);
    expect(text(dialog.querySelector(".eyebrow"))).toBe("Earlier versions");
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(notice()).not.toBeNull();

    buttonNamed(dialog, "Close").click();
    await gone();
    expect(target.querySelector("dialog")).toBeNull();
    expect(document.activeElement).toBe(heading());
  });

  it("offers to read more where the only news is one point, and marks its version as this one", async () => {
    const { target, notice } = start("0.1.26", "0.1.25");

    buttonNamed(notice() as HTMLElement, "Read more").click();
    const dialog = await whenRendered(target, "dialog");

    expect([...dialog.querySelectorAll(".badge")].map(text)).toEqual(["This version"]);
    expect(dialog.querySelector(".eyebrow")).toBeNull();
  });

  it("is announced once, also after the screen was left and opened again", async () => {
    const first = start("0.1.26", "0.1.25");
    const announced = await whenRendered(
      first.target,
      '[role="status"]',
      (region) => text(region) !== "",
    );
    expect(text(announced)).toBe("What’s new in Glissando 0.1.26");
    destroy();

    const again = mountStartScreen({ whatsNew: first.whatsNew });
    destroy = again.destroy;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    expect(again.target.querySelector('section[aria-labelledby="whats-new"]')).not.toBeNull();
    expect(text(again.target.querySelector('[role="status"]'))).toBe("");
  });

  it("speaks German to a German device", () => {
    const { notice, titles } = start("0.1.27", "0.1.25", {}, "de");

    expect(text(notice()?.querySelector("h2"))).toBe("Das ist neu seit 0.1.25");
    expect(titles()).toEqual(["Alpha", "Beta", "Gamma", "Epsilon"]);
    expect(findButtonNamed(notice() as HTMLElement, "Verstanden")).toBeDefined();
    expect(findButtonNamed(notice() as HTMLElement, "Alle 5 ansehen")).toBeDefined();
  });

  describe.each(["light", "dark"])("in %s", (theme) => {
    it.each([320, 390, 744, 1280])("fits a width of %i px", async (width) => {
      await page.viewport(width, 800);
      document.documentElement.setAttribute("data-theme", theme);
      const { notice } = start("0.1.27", "0.1.22", {}, "de");
      const box = (notice() as HTMLElement).getBoundingClientRect();

      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
      for (const button of (notice() as HTMLElement).querySelectorAll("button")) {
        expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(box.right);
      }
    });
  });
});
