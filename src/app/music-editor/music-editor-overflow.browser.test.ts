import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  mountDetailed,
  mountEditor,
  slideshowOfSongs,
  song,
  TRACK_MS,
  unmountEditor,
} from "./music-editor-harness";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "phone", width: 390, height: 844 },
] as const;

const PHONES = [
  { width: 320, height: 640 },
  { width: 412, height: 915 },
] as const;
const MIN_NAME_PX = 96;
const SAMPLE_ID = "Sommerwind am Strand";

afterEach(() => {
  unmountEditor();
  document.documentElement.removeAttribute("data-theme");
});

describe.each(["light", "dark"])("a sample song's row in %s", (theme) => {
  it.each(PHONES)(
    "gives a sample song's name at least 96 px at $width px",
    async ({ width, height }) => {
      await page.viewport(width, height);
      document.documentElement.setAttribute("data-theme", theme);
      mountEditor(
        slideshowOfSongs([
          song(SAMPLE_ID, TRACK_MS, { sampleTrack: "calm", volumeDb: -6 }),
          song("Herbst", TRACK_MS),
        ]),
      );

      const name = page.getByText(`${SAMPLE_ID}.mp3`, { exact: true }).first().element();

      expect(name.getBoundingClientRect().width).toBeGreaterThanOrEqual(MIN_NAME_PX);
      const box = name.getBoundingClientRect();
      const volume = name.closest("li")?.querySelector("[data-testid=volume-badge]");
      const other = volume?.getBoundingClientRect();
      expect(other).toBeDefined();
      const apart = (other?.left ?? 0) >= box.right || (other?.top ?? 0) >= box.bottom;
      expect(apart).toBe(true);
      const row = name.closest("li");
      expect(row?.scrollWidth).toBeLessThanOrEqual(row?.clientWidth ?? 0);
      const root = document.documentElement;
      expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
    },
  );
});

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
