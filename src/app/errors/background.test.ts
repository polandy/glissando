import { afterEach, describe, expect, it, vi } from "vitest";
import { inBackground } from "./background";

describe("inBackground", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("raises a rejection as an uncaught error for the global reporter", async () => {
    const error = new Error("boom");
    const raised = new Promise<unknown>((resolve) => {
      vi.stubGlobal("queueMicrotask", (task: () => void) => {
        try {
          task();
        } catch (thrown) {
          resolve(thrown);
        }
      });
    });
    inBackground(Promise.reject(error));
    expect(await raised).toBe(error);
  });

  it("raises nothing when the work succeeds", async () => {
    const queue = vi.fn();
    vi.stubGlobal("queueMicrotask", queue);
    inBackground(Promise.resolve());
    await Promise.resolve();
    await Promise.resolve();
    expect(queue).not.toHaveBeenCalled();
  });
});
