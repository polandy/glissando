import { afterEach, describe, expect, it } from "vitest";
import { embedStyles } from "../../build/embed-styles.ts";
import type { PageCopy } from "../html-export/page-contract";
import tokensCss from "../styles/tokens.css?raw";
import pageCss from "./page.css?raw";
import { createPageView } from "./page-view";

const ROOT_CLASS = "glissando-embed";
const COPY: PageCopy = {
  eyebrow: "Slideshow",
  summary: "3 pictures · 0:12",
  madeWith: "Made with Glissando",
  sampleMusicCredit: "",
  play: "Play",
  pause: "Pause",
  mute: "Mute",
  unmute: "Unmute",
  fullScreen: "Full screen",
  timeline: "Timeline",
  playAgain: "Play again",
  cannotPlay: "This slideshow cannot play.",
};

const mounted: HTMLElement[] = [];

function mount<Mounted extends HTMLElement>(element: Mounted, parent: HTMLElement): Mounted {
  parent.append(element);
  mounted.push(element);
  return element;
}

afterEach(() => {
  for (const element of mounted.splice(0)) element.remove();
});

function addEmbedStyles() {
  const style = document.createElement("style");
  style.textContent = embedStyles(pageCss, tokensCss, ROOT_CLASS);
  mount(style, document.head);
}

/** A view in a 320 x 180 px container away from the viewport's corner. */
function embeddedView() {
  addEmbedStyles();
  const container = document.createElement("div");
  container.className = ROOT_CLASS;
  container.style.cssText = "width: 320px; height: 180px; margin: 30px 0 0 40px";
  mount(container, document.body);
  const view = createPageView(container, {
    title: "Rome",
    copy: COPY,
    withFullScreen: true,
    withMusic: true,
    stateRoot: container,
  });
  return { container, view };
}

function find(container: HTMLElement, selector: string): HTMLElement {
  const element = container.querySelector<HTMLElement>(selector);
  if (element === null) throw new Error(`the view has no ${selector}`);
  return element;
}

function box(element: HTMLElement) {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
}

function expectInside(element: HTMLElement, container: HTMLElement) {
  const inner = box(element);
  const outer = box(container);
  expect(inner.right).toBeGreaterThan(inner.left);
  expect(inner.bottom).toBeGreaterThan(inner.top);
  expect(inner.left).toBeGreaterThanOrEqual(outer.left);
  expect(inner.top).toBeGreaterThanOrEqual(outer.top);
  expect(inner.right).toBeLessThanOrEqual(outer.right);
  expect(inner.bottom).toBeLessThanOrEqual(outer.bottom);
}

describe("the page's view under the embed's stylesheet", () => {
  it("lays the stage over exactly the container", () => {
    const { container, view } = embeddedView();

    const stage = view.stage.getBoundingClientRect();

    expect([stage.width, stage.height]).toEqual([320, 180]);
    expect(box(view.stage)).toEqual(box(container));
  });

  it("keeps the controls and both cards inside the container", () => {
    const { container, view } = embeddedView();

    view.showState("start");
    expectInside(find(container, ".start"), container);
    view.showState("playing");
    expectInside(view.controls, container);
    view.showState("ended");
    expectInside(find(container, ".end"), container);
  });

  it("fades the controls when the root says they are hidden", () => {
    const { view } = embeddedView();
    const opacity = () => getComputedStyle(view.controls).opacity;
    view.showState("playing");
    view.showControls(true);
    expect(opacity()).toBe("1");

    view.showControls(false);
    for (const fade of view.controls.getAnimations()) fade.finish();

    expect(opacity()).toBe("0");
  });

  it("leaves the document's own body and a .card outside the container unstyled", () => {
    const outside = document.createElement("div");
    outside.className = "card";
    mount(outside, document.body);
    const look = (element: HTMLElement) => {
      const { background, display } = getComputedStyle(element);
      return { background, display };
    };
    const before = { body: look(document.body), card: look(outside) };

    const { container } = embeddedView();

    expect(look(find(container, ".card")).display).toBe("grid");
    expect({ body: look(document.body), card: look(outside) }).toEqual(before);
  });
});
