import { afterEach, describe, expect, it, vi } from "vitest";
import { toggleFullscreen } from "./fullscreen";

const STUBBED = ["fullscreenEnabled", "fullscreenElement", "exitFullscreen"] as const;

const hosts: HTMLElement[] = [];

afterEach(() => {
  for (const name of STUBBED) Reflect.deleteProperty(document, name);
  for (const host of hosts.splice(0)) host.remove();
});

/** Stands in for the browser's full screen, which headless browsers refuse without a gesture. */
function stubFullscreen(enabled: boolean, current: Element | null) {
  const exit = vi.fn(() => Promise.resolve());
  const values = { fullscreenEnabled: enabled, fullscreenElement: current, exitFullscreen: exit };
  for (const name of STUBBED) {
    Object.defineProperty(document, name, { configurable: true, value: values[name] });
  }
  return { exit };
}

function requestableElement() {
  const element = document.createElement("div");
  const request = vi.fn(() => Promise.resolve());
  element.requestFullscreen = request;
  document.body.append(element);
  hosts.push(element);
  return { element, request };
}

/** The browser retargets the document's full screen element to the shadow host. */
function inFullscreenShadowTree(element: HTMLElement) {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  const shadow = host.attachShadow({ mode: "open" });
  shadow.append(element);
  Object.defineProperty(shadow, "fullscreenElement", { configurable: true, value: element });
  return stubFullscreen(true, host);
}

describe("toggleFullscreen", () => {
  it("takes the element full screen", () => {
    const { element, request } = requestableElement();
    const { exit } = stubFullscreen(true, null);

    toggleFullscreen(element);

    expect(request).toHaveBeenCalledOnce();
    expect(exit).not.toHaveBeenCalled();
  });

  it("leaves full screen when the element is full screen", () => {
    const { element, request } = requestableElement();
    const { exit } = stubFullscreen(true, element);

    toggleFullscreen(element);

    expect(exit).toHaveBeenCalledOnce();
    expect(request).not.toHaveBeenCalled();
  });

  it("leaves full screen for an element inside a shadow tree", () => {
    const { element, request } = requestableElement();
    const { exit } = inFullscreenShadowTree(element);

    toggleFullscreen(element);

    expect(exit).toHaveBeenCalledOnce();
    expect(request).not.toHaveBeenCalled();
  });

  it("takes the element full screen over another one and does not end the other's", () => {
    const { element, request } = requestableElement();
    const { exit } = stubFullscreen(true, document.createElement("div"));

    toggleFullscreen(element);

    expect(request).toHaveBeenCalledOnce();
    expect(exit).not.toHaveBeenCalled();
  });

  it("asks for nothing where the browser has no full screen", () => {
    const { element, request } = requestableElement();
    const { exit } = stubFullscreen(false, null);

    toggleFullscreen(element);

    expect(request).not.toHaveBeenCalled();
    expect(exit).not.toHaveBeenCalled();
  });
});
