import { afterEach, describe, expect, it } from "vitest";
import { mountWithTranslator } from "../testing/mount-with-translator";
import ProgressAnnouncer from "./ProgressAnnouncer.svelte";

let destroy: (() => void) | null = null;

afterEach(() => {
  destroy?.();
  destroy = null;
});

describe("ProgressAnnouncer", () => {
  it.each([
    [0.04, "Video: 0 %"],
    [0.37, "Video: 30 %"],
  ])("is a live region that names the job and speaks in steps: %f", (fraction, expected) => {
    const mounted = mountWithTranslator(ProgressAnnouncer, { label: "Video", fraction });
    destroy = mounted.destroy;

    expect(mounted.target.querySelector('[role="status"]')?.textContent).toBe(expected);
  });

  it("stays silent while inactive", () => {
    const mounted = mountWithTranslator(ProgressAnnouncer, {
      label: "Video",
      fraction: 0.5,
      active: false,
    });
    destroy = mounted.destroy;

    expect(mounted.target.querySelector('[role="status"]')?.textContent).toBe("");
  });
});
