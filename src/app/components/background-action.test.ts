import { describe, expect, it, vi } from "vitest";
import { BackgroundAction } from "./background-action.svelte";

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe("BackgroundAction", () => {
  it("keeps a rejection as failed and logs it", async () => {
    const log = vi.fn();
    const action = new BackgroundAction(log);
    const error = new Error("boom");
    action.run(() => Promise.reject(error));
    await settled();
    expect(action.failed).toBe(true);
    expect(log).toHaveBeenCalledWith(error);
  });

  it("retries the last action and clears the failure", async () => {
    const action = new BackgroundAction(() => undefined);
    const attempts = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(undefined);
    action.run(attempts);
    await settled();
    action.retry();
    expect(action.failed).toBe(false);
    await settled();
    expect(attempts).toHaveBeenCalledTimes(2);
    expect(action.failed).toBe(false);
  });

  it("counts a synchronous throw as a failure", async () => {
    const action = new BackgroundAction(() => undefined);
    action.run(() => {
      throw new Error("precondition");
    });
    await settled();
    expect(action.failed).toBe(true);
  });
});
