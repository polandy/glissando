import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync, type Component } from "svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, server } from "vitest/browser";
import type { ExportMenuState } from "../glissando-file/export-menu";
import { GARDEN, LAKE } from "../link-list/testing/fake-link-list-api";
import { mountLinks, unmountLinks } from "../link-list/testing/links-step-harness";
import DeleteDialog from "../screens/slideshow/DeleteDialog.svelte";
import { details } from "../screens/slideshow/mood-sheet-browser-harness";
import MoodStyleFold from "../screens/slideshow/MoodStyleFold.svelte";
import MoreMenu from "../screens/slideshow/MoreMenu.svelte";
import MoveToSheet from "../screens/slideshow/MoveToSheet.svelte";
import SetAsideNotice from "../screens/slideshow/SetAsideNotice.svelte";
import SetAsideSheet from "../screens/slideshow/SetAsideSheet.svelte";
import GlissandoFileSheet from "../screens/slideshow/share/GlissandoFileSheet.svelte";
import ShareChooser from "../screens/slideshow/share/ShareChooser.svelte";
import { finishTransitions } from "../testing/finish-transitions";
import { emulateCoarsePointer } from "../testing/coarse-pointer";
import { mountWithTranslator } from "../testing/mount-with-translator";
import { storedPicture } from "../testing/picture-fixtures";
import { touchTargetViolations } from "../testing/touch-target";

/** Firefox and WebKit cannot turn a coarse pointer on per test; Chromium can. */
const canEmulate = server.browser === "chromium";
const PHONE = { width: 390, height: 844 };
const THEMES = ["light", "dark"] as const;
const SUBJECT = { title: "Sommer am See", pictureCount: 12, durationSeconds: 90, hasMusic: true };
const IDLE: ExportMenuState = { kind: "idle", sizeBytes: 4_000_000 };

let destroy = () => {};
beforeEach(async () => {
  await page.viewport(PHONE.width, PHONE.height);
  await emulateCoarsePointer(true);
});
afterEach(async () => {
  destroy();
  destroy = () => {};
  document.documentElement.removeAttribute("data-theme");
  await emulateCoarsePointer(false);
});

function mount<Props extends Record<string, unknown>>(
  component: Component<Props>,
  props: Props,
): HTMLElement {
  const mounted = mountWithTranslator(component, props);
  destroy = mounted.destroy;
  return mounted.target;
}

describe.skipIf(!canEmulate).each(THEMES)("sheet touch targets, %s theme", (theme) => {
  beforeEach(() => document.documentElement.setAttribute("data-theme", theme));

  it("gives every control of the Mood sheet's transitions and motion a 44 px square", async () => {
    const target = mount(MoodStyleFold, {
      slideshow: details(),
      onTransition: () => {},
      onMotion: () => {},
      onReset: () => {},
    });
    target.querySelector<HTMLButtonElement>("button[aria-expanded]")?.click();
    flushSync();
    finishTransitions();

    expect(target.querySelectorAll('[role="radio"]')).toHaveLength(12);
    expect(touchTargetViolations(target)).toEqual([]);
  });

  it("gives every control of the share chooser a 44 px square", () => {
    const target = mount(ShareChooser, {
      subject: SUBJECT,
      link: { kind: "server", shared: null },
      exportState: IDLE,
      onServer: false,
      videoNoApple: true,
      onChooseLink: () => {},
      onChooseVideo: () => {},
      onChooseWebPage: () => {},
      onChooseFile: () => {},
      onClose: () => {},
    });

    expect(touchTargetViolations(target)).toEqual([]);
  });

  it("gives every control of the notice on pictures set aside a 44 px square", () => {
    const target = mount(SetAsideNotice, {
      count: 2,
      onLook: () => {},
      onTakeAllIn: () => {},
      onForget: () => {},
    });

    expect(touchTargetViolations(target)).toEqual([]);
  });

  it("gives every control of the sheet of pictures set aside a 44 px square", () => {
    const target = mount(SetAsideSheet, {
      groups: [
        { kind: "similar", keptId: "a", pictures: [storedPicture("s1")] },
        { kind: "blurry", pictures: [storedPicture("s2")] },
      ],
      count: 2,
      pictures: [storedPicture("a")],
      urls: new Map(),
      onTakeIn: () => {},
      onTakeAllIn: () => {},
      onClose: () => {},
    });

    expect(touchTargetViolations(target)).toEqual([]);
  });

  it("gives every control of the Glissando file sheet a 44 px square", () => {
    const target = mount(GlissandoFileSheet, {
      subject: SUBJECT,
      exportState: IDLE,
      onSave: () => Promise.resolve({ kind: "saved" } as never),
      onBack: () => {},
      onClose: () => {},
    });

    expect(touchTargetViolations(target)).toEqual([]);
  });

  it("gives every control of the move sheet a 44 px square", () => {
    const target = mount(MoveToSheet, {
      orderLength: 12,
      startNumber: 3,
      onMove: () => {},
      onCancel: () => {},
    });

    expect(touchTargetViolations(target)).toEqual([]);
  });

  it("gives every control of the delete dialog a 44 px square", () => {
    const target = mount(DeleteDialog, {
      title: "Sommer am See",
      pictureCount: 12,
      onServer: true,
      onKeep: () => {},
      onDelete: () => {},
    });

    expect(touchTargetViolations(target)).toEqual([]);
  });

  it("gives every control of the list of links a 44 px square", async () => {
    const list = mountLinks([LAKE, GARDEN]);
    destroy = unmountLinks;
    expect(list.entry()?.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    await list.open();

    expect(list.sheet().querySelectorAll("li button")).toHaveLength(3);
    expect(touchTargetViolations(list.sheet())).toEqual([]);
  });

  it("gives every item of the more menu a 44 px square", () => {
    const target = mount(MoreMenu, {
      onDelete: () => {},
      storage: { kind: "device", fromImmich: 2, fromDevice: 10 },
      pictureCount: 12,
      onStorageAction: () => {},
      focusFailed: 3,
      onFocus: () => {},
    });
    // The toggle sits in a header in the app; the margin keeps its pad inside the viewport.
    target.style.padding = "40px";
    expect(touchTargetViolations(target)).toEqual([]);

    target.querySelector<HTMLButtonElement>('button[aria-label="Mehr"]')?.click();
    flushSync();
    expect(target.querySelectorAll('[role="menuitem"]').length).toBeGreaterThan(0);

    // The open menu's scrim lies over the toggle: a tap there closes the menu.
    const items = touchTargetViolations(target).filter(
      (line) => !line.startsWith("button.icon-btn"),
    );
    expect(items).toEqual([]);
  });
});
