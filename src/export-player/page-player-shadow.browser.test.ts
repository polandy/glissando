import { afterEach, describe, expect, it } from "vitest";
import { createPageView } from "./page-view";
import {
  CLOSABLE,
  closeButton,
  closePages,
  fakeFullscreen,
  showPaused,
} from "./testing/page-player-harness";

const hosts: HTMLElement[] = [];

afterEach(() => {
  closePages();
  for (const host of hosts.splice(0)) host.remove();
});

describe("a page player inside a shadow tree", () => {
  it("leaves its own full screen on a click on Close", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    hosts.push(host);
    const shadow = host.attachShadow({ mode: "open" });
    const container = document.createElement("div");
    shadow.append(container);
    const view = createPageView(container, { stateRoot: container, ...CLOSABLE });
    await showPaused(view);
    Object.defineProperty(shadow, "fullscreenElement", { configurable: true, value: container });
    const { exit } = fakeFullscreen(host);

    closeButton(view).click();

    expect(exit).toHaveBeenCalledOnce();
  });
});
