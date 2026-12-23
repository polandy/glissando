import { afterEach, describe, expect, it } from "vitest";
import { keepToastsClear } from "./toast-clearance";

const root = document.documentElement;
const clearance = () => root.style.getPropertyValue("--gl-toast-clearance");

/** Resolves once the published clearance reads `expected`. */
function publishes(expected: string): Promise<void> {
  return new Promise((resolve) => {
    const observer = new MutationObserver(check);
    function check(): void {
      if (clearance() !== expected) return;
      observer.disconnect();
      resolve();
    }
    observer.observe(root, { attributes: true, attributeFilter: ["style"] });
    check();
  });
}

let cleanUp = () => {};
afterEach(() => cleanUp());

/** A bar in the page's flow, below content taller than the viewport. */
function barBelowTheFold() {
  const content = document.createElement("div");
  content.style.height = `${root.clientHeight * 2}px`;
  const bar = document.createElement("footer");
  bar.style.height = "40px";
  document.body.style.margin = "0";
  document.body.append(content, bar);
  const action = keepToastsClear(bar);
  cleanUp = () => {
    action.destroy();
    content.remove();
    bar.remove();
    document.body.style.margin = "";
    window.scrollTo(0, 0);
  };
  return { content };
}

describe("keepToastsClear", () => {
  it("asks for no room while the bar is below the fold", async () => {
    barBelowTheFold();

    await publishes("0px");
    expect(clearance()).toBe("0px");
  });

  it("makes room once scrolling brings the bar into view", async () => {
    barBelowTheFold();

    window.scrollTo(0, root.scrollHeight);

    await publishes("40px");
    expect(clearance()).toBe("40px");
  });

  it("makes room once shorter content brings the bar into view", async () => {
    const { content } = barBelowTheFold();
    await publishes("0px");

    content.style.height = `${root.clientHeight - 40}px`;

    await publishes("40px");
    expect(clearance()).toBe("40px");
  });
});
