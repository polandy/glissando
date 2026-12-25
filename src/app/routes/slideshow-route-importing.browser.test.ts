import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { FakePictureChecker } from "../../culling/testing/fake-picture-checker";
import { FocusPass } from "../../library/focus-pass";
import { FakeFocusDetector } from "../../library/testing/fake-focus-detector";
import { pictureFile, sessionWith } from "../import/testing/import-session-fixtures";
import { findButtonNamed } from "../testing/by-role";
import { whenRendered } from "../testing/when-rendered";
import { mountRoute, storeWithShow, unmountRoute } from "./slideshow-route-harness";
import { press, storedIds, whenStripHolds } from "./testing/set-aside-route-harness";

const SIZES = [
  { width: 320, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 1194, height: 834 },
] as const;
const THEMES = ["light", "dark"] as const;
const BANNER = "Deine Bilder kommen herein";
const SHARP = { sharpness: 1000, hash: 0x0f0f_0f0f_0f0f_0f0fn };
const BLURRY = { sharpness: 1, hash: 0x00ff_ff00_00ff_ff00n };

// A player granted fullscreen would leave Chromium's window at a size no later case can change.
beforeEach(() => {
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: false });
});

afterEach(() => {
  Reflect.deleteProperty(document, "fullscreenEnabled");
  unmountRoute();
  document.documentElement.removeAttribute("data-theme");
});

/** The screen of "show" (a, b) while two pictures and a text file come in; each waits for `release`. */
async function mountImporting() {
  const store = await storeWithShow();
  const gates = new Map(
    ["second.jpg", "third.jpg"].map((name) => [name, Promise.withResolvers<undefined>()]),
  );
  const { session } = sessionWith(store, {
    checker: new FakePictureChecker({
      "thumbnail second.jpg": SHARP,
      "thumbnail third.jpg": BLURRY,
    }),
    decode: async (file) => {
      await gates.get(file.name)?.promise;
      const blob = (kind: string) => new Blob([`${kind} ${file.name}`]);
      return { width: 300, height: 200, display: blob("display"), thumbnail: blob("thumbnail") };
    },
  });
  session.addPictures([
    pictureFile("second.jpg", "2025-07-02T10:00:00Z"),
    pictureFile("third.jpg", "2025-07-03T10:00:00Z"),
    new File(["notes"], "notes.txt", { type: "text/plain" }),
  ]);
  const focusPass = new FocusPass({
    store,
    detector: new FakeFocusDetector(() => ({ kind: "none" })),
    log: () => {},
    reportError: () => {},
  });
  const mounted = mountRoute(store, focusPass, null);
  const ended = mounted.runningImports.start(await store.getSlideshow("show"), session.intake);
  await whenRendered(mounted.target, ".strip .pick");
  await whenShown(mounted.target, `${BANNER} · 0 von 2`);
  const release = (name: string) => gates.get(name)?.resolve(undefined);
  return { ...mounted, store, session, ended, release };
}

const text = (element: Element) => element.textContent.replace(/\s+/g, " ");

const whenShown = (target: HTMLElement, wanted: string) =>
  whenRendered(target, "*", () => text(target).includes(wanted));

const whenNotShown = (target: HTMLElement, unwanted: string) =>
  whenRendered(target, "*", () => !text(target).includes(unwanted));

describe("the slideshow's screen while its pictures still come in", () => {
  it("shows an arriving picture at once and keeps it through the editor's next save", async () => {
    const { target, store, errors, release } = await mountImporting();

    release("second.jpg");
    await whenStripHolds(target, 3);
    await whenShown(target, `${BANNER} · 1 von 2`);
    press(target, "Mischen");
    const saved = await store.getSlideshow("show");

    expect(saved.ownOrder).toBe(true);
    expect(saved.pictures.map(({ fileName }) => fileName).toSorted()).toEqual([
      "a.jpg",
      "b.jpg",
      "second.jpg",
    ]);
    expect(errors).toEqual([]);
  });

  it("has a picture still being stored when the screen opens again, also after the next save", async () => {
    const { target, props, store, runningImports, errors, release } = await mountImporting();
    const write = store.updateSlideshowWith.bind(store);
    const writing = Promise.withResolvers<undefined>();
    store.updateSlideshowWith = async (id, edit) => {
      await writing.promise;
      return write(id, edit);
    };
    release("second.jpg");
    await whenStripHolds(target, 3);
    unmountRoute();

    const { focusPass, setAside, skippedFiles } = props;
    const again = mountRoute(store, focusPass, null, setAside, skippedFiles, runningImports);
    await whenStripHolds(again.target, 3);
    press(again.target, "Mischen");

    expect((await store.getSlideshow("show")).pictures).toHaveLength(3);
    writing.resolve(undefined);
    expect([...errors, ...again.errors]).toEqual([]);
  });

  it("gives the length as approximate until all are in", async () => {
    const { target, release, ended } = await mountImporting();
    expect(text(target)).toContain("ca. ");

    release("second.jpg");
    release("third.jpg");
    await ended;
    await whenNotShown(target, BANNER);

    expect(text(target)).not.toContain("ca. ");
  });

  it("says at the end what was set aside and what could not be read", async () => {
    const { target, store, release, ended, toaster } = await mountImporting();
    release("second.jpg");
    release("third.jpg");
    await ended;

    await whenShown(target, "1 Bild beiseitegelegt");
    await whenShown(target, "notes.txt");

    expect(await storedIds(store)).toHaveLength(3);
    expect(target.querySelectorAll(".strip .pick")).toHaveLength(3);
    expect(toaster.current?.text).toBe("ready 3");
  });

  it("Stoppen keeps what is in and takes the banner away", async () => {
    const { target, store, release, ended } = await mountImporting();
    release("second.jpg");
    await whenStripHolds(target, 3);

    press(target, "Stoppen");
    expect(findButtonNamed(target, "Stoppen")).toBeUndefined();
    release("third.jpg");
    await ended;

    const { pictures } = await store.getSlideshow("show");
    expect(pictures.map(({ fileName }) => fileName)).toEqual(["a.jpg", "b.jpg", "second.jpg"]);
  });

  it("leaves a running player alone; opened next, it has the new picture", async () => {
    const { target, props, release } = await mountImporting();
    props.playing = { pictureId: null } as never;
    const before = await whenRendered(target, ".counter");
    expect(before.textContent).toMatch(/ \/ 2$/);

    release("second.jpg");
    await whenStripHolds(target, 3);
    expect(before.isConnected).toBe(true);
    expect(before.textContent).toMatch(/ \/ 2$/);

    props.playing = null;
    await whenRendered(target, "*", () => target.querySelector(".counter") === null);
    props.playing = { pictureId: null } as never;
    expect((await whenRendered(target, ".counter")).textContent).toMatch(/ \/ 3$/);
  });

  it.each(THEMES)("never scrolls sideways, %s theme", async (theme) => {
    document.documentElement.setAttribute("data-theme", theme);
    const { target } = await mountImporting();
    for (const { width, height } of SIZES) {
      await page.viewport(width, height);
      expect(text(target)).toContain(BANNER);
      const { scrollWidth, clientWidth } = document.documentElement;
      expect(scrollWidth, `at ${width}`).toBeLessThanOrEqual(clientWidth);
    }
  });
});
