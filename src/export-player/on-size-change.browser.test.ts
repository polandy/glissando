import { afterEach, describe, expect, it, vi } from "vitest";
import { onSizeChange } from "./on-size-change";

let element: HTMLElement;
const cleanUps: (() => void)[] = [];
afterEach(() => {
  for (const cleanUp of cleanUps.splice(0)) cleanUp();
});

function openElement(): void {
  element = document.createElement("div");
  element.style.cssText = "width:320px;height:180px";
  document.body.append(element);
  cleanUps.push(() => element.remove());
}

/** Watches `element` until the returned controller aborts; `told` settles at the first change. */
function watch() {
  const watching = new AbortController();
  cleanUps.push(() => watching.abort());
  const changed = vi.fn<() => void>();
  const told = new Promise<void>((resolve) => {
    changed.mockImplementation(resolve);
  });
  onSizeChange(element, changed, watching.signal);
  return { watching, changed, told };
}

/** Observers report in the order they were created, so an earlier one has reported by then. */
function laterObserverReported(): Promise<void> {
  return new Promise((resolve) => {
    const observer = new ResizeObserver(() => resolve());
    observer.observe(element);
    cleanUps.push(() => observer.disconnect());
  });
}

describe("onSizeChange", () => {
  it("tells a change of the element's size", async () => {
    openElement();
    const { changed, told } = watch();

    element.style.height = "160px";

    await told;
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("does not tell the size the element had from the start", async () => {
    openElement();
    const { changed } = watch();

    await laterObserverReported();

    expect(changed).not.toHaveBeenCalled();
  });

  it("tells nothing once the signal aborted", async () => {
    openElement();
    const { watching, changed } = watch();

    watching.abort();
    element.style.height = "160px";
    await laterObserverReported();

    expect(changed).not.toHaveBeenCalled();
  });
});
