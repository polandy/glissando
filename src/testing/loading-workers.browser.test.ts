import { afterEach, describe, expect, it } from "vitest";
import { loadingWorkerCount, workersLoaded } from "./loading-workers";

const ECHO = "self.addEventListener('message', ({ data }) => self.postMessage(data));";

const urls: string[] = [];

function moduleUrl(source: string): string {
  const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
  urls.push(url);
  return url;
}

function startWorker(url: string): Worker {
  return new Worker(url, { type: "module" });
}

afterEach(() => {
  for (const url of urls.splice(0)) URL.revokeObjectURL(url);
});

describe("workersLoaded", () => {
  it("waits for a worker until its first message", async () => {
    const worker = startWorker(moduleUrl(ECHO));
    expect(loadingWorkerCount()).toBe(1);

    worker.postMessage("hello");
    await workersLoaded();

    expect(loadingWorkerCount()).toBe(0);
    worker.terminate();
  });

  it("does not wait for a worker whose module fails to load", async () => {
    startWorker(moduleUrl("throw new Error('refused')"));
    expect(loadingWorkerCount()).toBe(1);

    await workersLoaded();

    expect(loadingWorkerCount()).toBe(0);
  });

  it("waits for a worker started during the wait", async () => {
    const first = startWorker(moduleUrl(ECHO));
    const loaded = workersLoaded();
    const second = startWorker(moduleUrl(ECHO));
    // The second speaks only after the first, so a wait for the first alone ends too early.
    first.addEventListener("message", () => second.postMessage("hello"));

    first.postMessage("hello");
    await loaded;

    expect(loadingWorkerCount()).toBe(0);
    first.terminate();
    second.terminate();
  });
});
