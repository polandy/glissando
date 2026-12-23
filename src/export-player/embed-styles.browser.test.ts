import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { embedStyles } from "../../build/embed-styles.ts";
import type { PageCopy } from "../html-export/page-contract";
import tokensCss from "../styles/tokens.css?raw";
import pageCss from "./page.css?raw";
import { createPageView, type PageView } from "./page-view";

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

function addEmbedStyles(css = pageCss) {
  const style = document.createElement("style");
  style.textContent = embedStyles(css, tokensCss, ROOT_CLASS);
  mount(style, document.head);
}

/** A view in a 320 x 180 px container away from the viewport's corner. */
function embeddedView(options: { readonly title?: string; readonly closeLabel?: string } = {}) {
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
    ...options,
  });
  return { container, view };
}

const LONG_TITLE = "Three weeks along the coast of Portugal, from Porto to Lagos and back again";
const PHONES = [
  { width: 390, height: 844 },
  { width: 568, height: 320 },
  { width: 844, height: 390 },
] as const;

/** page.css's padding of a card. */
const CARD_PADDING = 24;

function closeButton(view: PageView): HTMLButtonElement {
  if (view.close === null) throw new Error("the view has no close button");
  return view.close;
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

  it("puts the close button in the container's corner, big enough for a finger", () => {
    const { container, view } = embeddedView({ closeLabel: "Close" });
    const close = closeButton(view);

    const { right, top } = box(container);

    expect(box(close)).toEqual({
      left: right - 56,
      top: top + 12,
      right: right - 12,
      bottom: top + 56,
    });
  });

  it.each(["start", "paused", "ended", "error"] as const)(
    "keeps the close button in the state %s, also with the controls hidden",
    (state) => {
      const { view } = embeddedView({ closeLabel: "Close" });
      const close = closeButton(view);
      const look = () => {
        for (const fade of close.getAnimations()) fade.finish();
        const { opacity, pointerEvents } = getComputedStyle(close);
        return { opacity, pointerEvents };
      };
      view.showState("playing");
      view.showControls(false);
      expect(look()).toEqual({ opacity: "0", pointerEvents: "none" });

      view.showState(state);

      expect(look()).toEqual({ opacity: "1", pointerEvents: "auto" });
    },
  );

  it.each(PHONES)(
    "keeps a long title clear of the close button at $width x $height",
    async ({ width, height }) => {
      const before = { width: window.innerWidth, height: window.innerHeight };
      await page.viewport(width, height);
      try {
        const { container, view } = embeddedView({ closeLabel: "Close", title: LONG_TITLE });
        container.style.cssText = `width: ${width}px; height: ${height}px`;
        view.showState("start");
        const close = box(closeButton(view));

        const title = box(find(container, ".start .title"));

        expect(title.right).toBeGreaterThan(title.left);
        expect(title.right <= close.left || title.top >= close.bottom).toBe(true);
        expect(container.scrollWidth).toBeLessThanOrEqual(container.clientWidth);
      } finally {
        await page.viewport(before.width, before.height);
      }
    },
  );

  it.each([
    { viewport: { width: 390, height: 844 }, container: { width: 360, height: 300 } },
    { viewport: { width: 390, height: 844 }, container: { width: 390, height: 320 } },
  ])(
    "keeps a long title clear in a landscape container $container.width x $container.height inside a portrait viewport",
    async ({ viewport, container: size }) => {
      const before = { width: window.innerWidth, height: window.innerHeight };
      await page.viewport(viewport.width, viewport.height);
      try {
        const { container, view } = embeddedView({ closeLabel: "Close", title: LONG_TITLE });
        container.style.cssText = `width: ${size.width}px; height: ${size.height}px`;
        view.showState("start");
        const close = box(closeButton(view));

        const title = box(find(container, ".start .title"));

        expect(title.right).toBeGreaterThan(title.left);
        expect(title.right <= close.left || title.top >= close.bottom).toBe(true);
        expect(container.scrollWidth).toBeLessThanOrEqual(container.clientWidth);
      } finally {
        await page.viewport(before.width, before.height);
      }
    },
  );

  it.each([
    { width: 320, height: 480 },
    { width: 480, height: 320 },
  ])(
    "gives the title the card's whole width in a $width x $height container",
    async ({ width, height }) => {
      const before = { width: window.innerWidth, height: window.innerHeight };
      await page.viewport(844, 390);
      try {
        const { container, view } = embeddedView({ closeLabel: "Close", title: LONG_TITLE });
        container.style.cssText = `width: ${width}px; height: ${height}px`;
        view.showState("start");

        const title = find(container, ".start .title").getBoundingClientRect();

        expect(title.width).toBe(width - 2 * CARD_PADDING);
      } finally {
        await page.viewport(before.width, before.height);
      }
    },
  );

  it("keeps a closable card's title out of the side safe areas", () => {
    const inset = 47;
    const { container, view } = embeddedView({ closeLabel: "Close", title: LONG_TITLE });
    // Stands in for the side insets, which are 0 on a desktop browser.
    addEmbedStyles(pageCss.replace(/env\(safe-area-inset-(left|right)\)/g, `${inset}px`));
    container.style.cssText = "width: 480px; height: 320px";
    view.showState("start");

    const title = box(find(container, ".start .title"));

    expect(title.left - box(container).left).toBe(CARD_PADDING + inset);
    expect(box(container).right - title.right).toBe(CARD_PADDING + inset);
  });

  it("keeps the end card's long title below the close button", () => {
    const { container, view } = embeddedView({ closeLabel: "Close", title: LONG_TITLE });
    container.style.cssText = "width: 360px; height: 200px";
    view.showState("ended");

    const title = box(find(container, ".end .title"));

    expect(title.top).toBeGreaterThanOrEqual(box(closeButton(view)).bottom);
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
