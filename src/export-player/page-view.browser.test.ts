import { afterEach, describe, expect, it } from "vitest";
import type { PageCopy } from "../html-export/page-contract";
import { createPageView, type PageViewOptions } from "./page-view";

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

const OPTIONS: Omit<PageViewOptions, "stateRoot"> = {
  title: "Rome",
  copy: COPY,
  withFullScreen: true,
  withMusic: true,
};

function view(options: Partial<PageViewOptions> = {}) {
  const document = window.document.implementation.createHTMLDocument("page");
  const view = createPageView(document.body, {
    ...OPTIONS,
    stateRoot: document.documentElement,
    ...options,
  });
  return { document, view };
}

function inContainer() {
  const document = window.document.implementation.createHTMLDocument("page");
  const container = document.createElement("div");
  document.body.append(container);
  return {
    document,
    container,
    view: createPageView(container, { ...OPTIONS, stateRoot: container }),
  };
}

const mounted: HTMLElement[] = [];

function mount<Mounted extends HTMLElement>(element: Mounted): Mounted {
  document.body.append(element);
  mounted.push(element);
  return element;
}

afterEach(() => {
  for (const element of mounted.splice(0)) element.remove();
});

/** A view that holds the focus, in the test page's own document: focus needs a window. */
function holdingFocus() {
  const root = mount(document.createElement("div"));
  return { root, view: createPageView(root, { ...OPTIONS, stateRoot: root, holdsFocus: true }) };
}

describe("createPageView", () => {
  it("offers a mute button only for a slideshow with music", () => {
    const withMusic = view();
    const silent = view({ withMusic: false });

    expect(withMusic.view.toggleMute?.getAttribute("aria-label")).toBe(COPY.mute);
    expect(silent.document.querySelector(".controls button")).not.toBeNull();
    expect(silent.view.toggleMute).toBeNull();
    expect(silent.document.querySelector(`[aria-label="${COPY.mute}"]`)).toBeNull();
  });

  it("names the big Play by the start label it is given, and the bar's button by the copy", () => {
    const { view: page } = view({ startLabel: "Play with sound" });

    expect(page.bigPlay.getAttribute("aria-label")).toBe("Play with sound");
    expect(page.togglePlay.getAttribute("aria-label")).toBe(COPY.play);
  });

  it("names the big Play by the copy when no start label is given", () => {
    const { view: page } = view();

    expect(page.bigPlay.getAttribute("aria-label")).toBe(COPY.play);
  });

  it("offers a close button only when it is given a label", () => {
    const closable = view({ closeLabel: "Close" });
    const plain = view();

    expect(closable.document.body.firstElementChild).toBe(closable.view.close);
    expect(closable.view.close?.className).toBe("close");
    expect(plain.document.querySelector(".controls button")).not.toBeNull();
    expect(plain.view.close).toBeNull();
    expect(plain.document.querySelector(".close")).toBeNull();
  });

  it("names the close button by the label", () => {
    const { view: page } = view({ closeLabel: "Schließen" });

    expect(page.close?.getAttribute("aria-label")).toBe("Schließen");
    expect(page.close?.textContent).toBe("");
  });

  it("takes the close button out on remove", () => {
    const { document, view: page } = view({ closeLabel: "Close" });
    expect(page.close?.parentElement).toBe(document.body);

    page.remove();

    expect(document.body.children).toHaveLength(0);
  });

  it("makes the timeline a focusable slider that tells its position", () => {
    const { view: page } = view();

    page.showTime(65, 120);

    expect(page.track.getAttribute("role")).toBe("slider");
    expect(page.track.tabIndex).toBe(0);
    expect(page.track.getAttribute("aria-valuenow")).toBe("65");
    expect(page.track.getAttribute("aria-valuemax")).toBe("120");
    expect(page.track.getAttribute("aria-valuetext")).toBe("1:05 / 2:00");
  });

  it("shows the start card while loading, but announces only that it is loading", () => {
    const { document, view: page } = view();

    expect(document.querySelector<HTMLElement>(".start")?.hidden).toBe(false);
    expect(page.controls.hidden).toBe(true);
    expect(page.state).toBe("loading");
    expect(document.documentElement.getAttribute("data-state")).toBe("loading");
  });

  it("reports the state it shows", () => {
    const { view: page } = view();

    page.showState("paused");

    expect(page.state).toBe("paused");
  });

  it("takes all of its elements out of the document, and only its own", () => {
    const { document, view: page } = view();
    const other = document.createElement("div");
    document.body.append(other);

    page.remove();

    expect([...document.body.children]).toEqual([other]);
  });

  it("shows no sample-music credit below madeWith when the copy carries none", () => {
    const { document } = view();

    const made = document.querySelector(".made");
    expect(made?.textContent).toBe(COPY.madeWith);
  });

  it("shows the sample-music credit below madeWith when the copy carries one", () => {
    const { document } = view({
      copy: { ...COPY, sampleMusicCredit: "Music: Glissando, CC BY-NC 4.0" },
    });

    const made = document.querySelector(".made");
    expect(made?.textContent).toBe(`${COPY.madeWith}Music: Glissando, CC BY-NC 4.0`);
  });

  it("builds its elements inside the container it is given and leaves the body alone", () => {
    const { document, container } = inContainer();

    expect(container.children).toHaveLength(4);
    expect([...document.body.children]).toEqual([container]);
  });

  it("shows its state and its controls on the state root it is given, not on the document", () => {
    const { document, container, view: page } = inContainer();

    page.showControls(false);

    expect(container.getAttribute("data-state")).toBe("loading");
    expect(container.getAttribute("data-controls")).toBe("hidden");
    expect(document.documentElement.hasAttribute("data-state")).toBe(false);
    expect(document.documentElement.hasAttribute("data-controls")).toBe(false);
  });

  it("takes its elements out of the container on remove", () => {
    const { document, container, view: page } = inContainer();

    page.remove();

    expect(container.children).toHaveLength(0);
    expect([...document.body.children]).toEqual([container]);
  });

  it("takes the focus when the button that had it is hidden", () => {
    const { root, view: page } = holdingFocus();
    page.showState("start");
    page.bigPlay.focus();
    expect(document.activeElement).toBe(page.bigPlay);

    page.showState("playing");

    expect(document.activeElement).toBe(root);
  });

  it("takes the focus when an error hides the Play button", () => {
    const { root, view: page } = holdingFocus();
    page.showState("start");
    page.bigPlay.focus();
    expect(document.activeElement).toBe(page.bigPlay);

    page.showError("NotSupportedError");

    expect(document.activeElement).toBe(root);
  });

  it("leaves a focus outside the view where it is", () => {
    const { view: page } = holdingFocus();
    const outside = mount(document.createElement("input"));
    page.showState("start");
    outside.focus();

    page.showState("playing");

    expect(page.bigPlay.closest("[hidden]")).not.toBeNull();
    expect(document.activeElement).toBe(outside);
  });

  it("leaves the focus on a button that stays", () => {
    const { view: page } = holdingFocus();
    page.showState("playing");
    page.togglePlay.focus();

    page.showState("paused");

    expect(page.state).toBe("paused");
    expect(document.activeElement).toBe(page.togglePlay);
  });

  it("gives the root's focusability back on remove", () => {
    const { root, view: page } = holdingFocus();
    expect(root.getAttribute("tabindex")).toBe("-1");

    page.remove();

    expect(root.hasAttribute("tabindex")).toBe(false);
  });

  it("does not make the document element focusable", () => {
    const { document } = view();

    expect(document.documentElement.getAttribute("data-state")).toBe("loading");
    expect(document.documentElement.hasAttribute("tabindex")).toBe(false);
  });
});
