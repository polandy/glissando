import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import type { StoredPicture } from "../../library/stored-slideshow";
import { mountWithTranslator } from "../testing/mount-with-translator";
import ImportPicturesStrip from "./ImportPicturesStrip.svelte";

/** The narrowest phone the bar is held to, in CSS pixels. */
const NARROW = { width: 360, height: 740 };
const DESKTOP = { width: 1280, height: 900 };

const picture = (id: string): StoredPicture => ({
  id,
  capturedAt: "2025-07-01T10:00:00Z",
  fileName: `${id}.jpg`,
  width: 100,
  height: 100,
  colours: { veil: "#404040", accent: "#C0C0C0" },
});

let destroy = (): void => undefined;
beforeEach(async () => {
  await page.viewport(NARROW.width, NARROW.height);
});
afterEach(async () => {
  destroy();
  document.querySelector(".screen")?.remove();
  await page.viewport(DESKTOP.width, DESKTOP.height);
});

it("on a phone the adding bar keeps its actions and Done in one row inside the bar", () => {
  const ids = ["a", "b", "c"];
  const mounted = mountWithTranslator(ImportPicturesStrip, {
    pictures: ids.map(picture),
    urls: new Map(ids.map((id) => [id, "data:,"])),
    pending: 0,
    busy: false,
    onAddMore: { onPickFiles: () => {}, onPickFolder: () => {} },
    onOpenImmich: null,
    onRemove: () => {},
    onView: () => {},
  });
  destroy = mounted.destroy;
  // The query container the app's screens provide (base.css).
  const screen = document.createElement("div");
  screen.className = "screen";
  document.body.append(screen);
  screen.append(mounted.target);

  mounted.target.querySelectorAll<HTMLButtonElement>(".strip button.pick")[1]?.click();
  flushSync();

  const bar = mounted.target.querySelector<HTMLElement>('[role="toolbar"]');
  expect(bar).not.toBeNull();
  const barBox = bar?.getBoundingClientRect();
  const buttons = [...(bar?.querySelectorAll("button") ?? [])];
  expect(buttons.length).toBe(3);
  // One row shares the buttons' vertical centre.
  const centre = (box: DOMRect) => Math.round(box.top + box.height / 2);
  const centres = new Set(buttons.map((button) => centre(button.getBoundingClientRect())));
  expect(centres.size).toBe(1);
  for (const button of buttons) {
    expect(button.getBoundingClientRect().bottom).toBeLessThanOrEqual(barBox?.bottom ?? 0);
  }
});
