import "../../styles/tokens.css";
import "../../styles/base.css";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { server, userEvent } from "vitest/browser";
import { STORAGE_FULL } from "../start/new-slideshow-state";
import { buttonNamed, findButtonNamed } from "../testing/by-role";
import { whenRendered } from "../testing/when-rendered";
import { emulateReducedMotion } from "./testing/reduced-motion";
import { startWithNews, text } from "./testing/start-with-news";

// Spec: docs/dev/app/WHATSNEW_SCREEN.md
/** Firefox and WebKit cannot turn reduced motion on per test; Chromium can. */
const canEmulate = server.browser === "chromium";

let destroy = () => {};
afterEach(async () => {
  destroy();
  destroy = () => {};
  if (canEmulate) await emulateReducedMotion(false);
});

function start(...args: Parameters<typeof startWithNews>) {
  const started = startWithNews(...args);
  destroy = started.destroy;
  return started;
}

describe("What's new on the start screen", () => {
  it("shows nothing on first use", () => {
    const { notice, heading, seen } = start("0.1.27", null);

    expect(text(heading())).toBe("Your slideshows");
    expect(notice()).toBeNull();
    expect(seen()).toBe("0.1.27");
  });

  it("after an update names the version, its day and up to three points with their place", () => {
    const { notice, titles, versions, seen } = start("0.1.26", "0.1.25");

    expect(text(notice()?.querySelector("h2"))).toBe("What’s new");
    expect(text(notice()?.querySelector("header p"))).toMatch(
      /^Glissando 0\.1\.26 · (26 Dec|Dec 26)$/,
    );
    expect(versions()).toEqual([]);
    expect(titles()).toEqual(["Epsilon en"]);
    expect(text(notice()?.querySelector("li"))).toContain("Slideshow · Mood");
    expect(seen()).toBe("0.1.25");
  });

  it("after skipped versions shows the three newest, newest first, and names the seen version", () => {
    const { notice, titles, versions } = start("0.1.27", "0.1.22");

    expect(text(notice()?.querySelector("h2"))).toBe("What’s new since 0.1.22");
    expect(text(notice()?.querySelector("header p"))).toBe("Glissando 0.1.27 · 4 updates");
    expect(versions()).toEqual(["Glissando 0.1.27", "Glissando 0.1.26", "Glissando 0.1.24"]);
    expect(titles()).toEqual(["Alpha en", "Beta en", "Gamma en", "Epsilon en", "Zeta en"]);
  });

  it("after a rollback shows nothing", () => {
    const { notice, heading, seen } = start("0.1.26", "0.1.27");

    expect(text(heading())).toBe("Your slideshows");
    expect(notice()).toBeNull();
    expect(seen()).toBe("0.1.27");
  });

  it("shows nothing for a release without points", () => {
    const { notice, heading, seen } = start("0.1.25", "0.1.24");

    expect(text(heading())).toBe("Your slideshows");
    expect(notice()).toBeNull();
    expect(seen()).toBe("0.1.25");
  });

  it("closes with one tap, stores the version, moves the focus to the heading and stays away", async () => {
    const { notice, heading, gone, seen, startAgain } = start("0.1.26", "0.1.25");

    buttonNamed(notice() as HTMLElement, "Got it").click();

    expect(seen()).toBe("0.1.26");
    await gone();
    expect(document.activeElement).toBe(heading());
    expect(startAgain().unseen).toBe(false);
  });

  it("glides shut, out of reach while it does", () => {
    const { notice } = start("0.1.26", "0.1.25");

    buttonNamed(notice() as HTMLElement, "Got it").click();
    flushSync();

    const gliding = document
      .getAnimations()
      .map((animation) => (animation as CSSTransition).transitionProperty);
    expect(gliding).toContain("grid-template-rows");
    expect(notice()?.closest("[inert]")).not.toBeNull();
  });

  it.skipIf(!canEmulate)("goes at once under reduced motion", async () => {
    await emulateReducedMotion(true);
    const { notice } = start("0.1.26", "0.1.25");
    const glide = notice()?.closest(".glide") as HTMLElement;

    buttonNamed(glide, "Got it").click();
    flushSync();

    expect(glide.matches("[inert]")).toBe(true);
    expect(glide.getAnimations({ subtree: true })).toEqual([]);
    await expect.poll(notice).toBeNull();
  });

  it("closes with Escape, and a focus elsewhere on the screen stays where it is", async () => {
    const { target, gone, seen } = start("0.1.26", "0.1.25");
    const openFile = buttonNamed(target, "Open file");
    openFile.focus();

    await userEvent.keyboard("{Escape}");

    expect(seen()).toBe("0.1.26");
    await gone();
    expect(document.activeElement).toBe(openFile);
  });

  it("closes with Escape while nothing has the focus, which then goes to the heading", async () => {
    const { gone, heading } = start("0.1.26", "0.1.25");
    (document.activeElement as HTMLElement | null)?.blur();

    await userEvent.keyboard("{Escape}");

    await gone();
    expect(document.activeElement).toBe(heading());
  });

  it("leaves Escape to a menu open above it", async () => {
    const nothing = () => {};
    const { target, notice, seen } = start("0.1.26", "0.1.25", {
      cardActions: {
        onRename: nothing,
        onDuplicate: nothing,
        onSaveAsFile: nothing,
        onDelete: nothing,
      },
    });
    const more = target.querySelector<HTMLElement>('[aria-haspopup="menu"]');
    more?.click();
    await whenRendered(target, '[role="menu"]');

    await userEvent.keyboard("{Escape}");

    await expect.poll(() => target.querySelector('[role="menu"]')).toBeNull();
    expect(notice()).not.toBeNull();
    expect(seen()).toBe("0.1.25");
  });

  it.each([
    ["a dialog", "dialog", "open", ""],
    ["a blocking overlay", "div", "aria-modal", "true"],
  ])("leaves Escape to %s open above it", async (_layer, tag, attribute, value) => {
    const { notice, seen } = start("0.1.26", "0.1.25");
    const layer = document.createElement(tag);
    layer.setAttribute(attribute, value);
    document.body.append(layer);

    await userEvent.keyboard("{Escape}");
    layer.remove();

    expect(notice()).not.toBeNull();
    expect(seen()).toBe("0.1.25");
  });

  it("ignores every other key", async () => {
    const { notice, seen } = start("0.1.26", "0.1.25");

    await userEvent.keyboard("a");

    expect(notice()).not.toBeNull();
    expect(seen()).toBe("0.1.25");
  });

  it("never takes the focus when it appears", () => {
    const { notice } = start("0.1.26", "0.1.25");

    expect(notice()).not.toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it("waits while the library is empty: the hero keeps its one action", () => {
    const { target, notice, seen } = start("0.1.26", "0.1.25", { slideshows: [] });

    expect(findButtonNamed(target, "New slideshow")).toBeDefined();
    expect(notice()).toBeNull();
    expect(seen()).toBe("0.1.25");
  });

  it("shows above an empty library while the server library is on, which has no hero", () => {
    const { notice } = start("0.1.26", "0.1.25", {
      slideshows: [],
      server: { offline: false, slideshows: [] },
    });

    expect(notice()).not.toBeNull();
  });

  it("sits below what the screen has to say about an import", () => {
    const { target, notice } = start("0.1.26", "0.1.25", {
      newSlideshow: {
        bringingIn: false,
        problem: { kind: STORAGE_FULL },
        onDismissProblem: () => {},
      },
    });
    const problem = target.querySelector(".notice");

    expect(problem).not.toBeNull();
    expect(
      (problem as Element).compareDocumentPosition(notice() as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
