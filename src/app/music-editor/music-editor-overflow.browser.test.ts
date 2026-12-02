import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { mountDetailed, mountEditor, unmountEditor } from "./music-editor-harness";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "phone", width: 390, height: 844 },
] as const;

afterEach(() => unmountEditor());

describe.each(VIEWPORTS)("the music editor's side panel at $name width", ({ width, height }) => {
  it.each([
    ["Essentials", mountEditor],
    ["Details", mountDetailed],
  ] as const)("does not overflow sideways with %s", async (_name, mount) => {
    await page.viewport(width, height);
    mount();

    const panel = document.querySelector<HTMLElement>(".panel");
    expect(panel).not.toBeNull();
    expect(panel?.scrollWidth).toBeLessThanOrEqual(panel?.clientWidth ?? 0);
  });
});
