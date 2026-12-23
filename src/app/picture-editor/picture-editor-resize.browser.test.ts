// Spec: docs/dev/app/PICTURE_EDITOR.md
import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { element, mountEditor, unmountEditor, view } from "./picture-editor-harness";

const DESKTOP = { width: 1280, height: 900 };
const PHONE_WIDTH = 320;
/** A rounding error of the layout, not an overflow. */
const SLACK_PX = 0.5;

afterEach(() => unmountEditor());

/** Elements reaching past the screen's right edge, read before anything else runs. */
function pastTheEdge(screen: HTMLElement): string[] {
  const edge = screen.getBoundingClientRect().right + SLACK_PX;
  return [...screen.querySelectorAll("*")]
    .filter((part) => part.checkVisibility() && part.getBoundingClientRect().right > edge)
    .map((part) => part.getAttribute("class") ?? part.tagName);
}

describe("PictureEditorScreen while the window narrows", () => {
  it.each([
    ["a landscape", { width: 400, height: 300 }],
    ["a portrait", { width: 300, height: 400 }],
  ])("has nothing past its edge in the first layout, with %s picture", async (_, size) => {
    await page.viewport(DESKTOP.width, DESKTOP.height);
    mountEditor(view({ size }));
    const picture = element(".pic");
    await expect.poll(() => picture.getBoundingClientRect().width).toBeGreaterThan(PHONE_WIDTH / 2);
    const screen = element(".screen");

    screen.style.width = `${PHONE_WIDTH}px`;

    expect(pastTheEdge(screen)).toEqual([]);
    expect(screen.scrollWidth).toBeLessThanOrEqual(screen.clientWidth);
  });
});
