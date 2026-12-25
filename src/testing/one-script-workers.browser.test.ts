import { describe, expect, it } from "vitest";
import type { ScriptUrls } from "./script-urls-worker";

function scriptUrls(): Promise<ScriptUrls> {
  const worker = new Worker(new URL("./script-urls-worker.ts", import.meta.url), {
    type: "module",
  });
  return new Promise((resolve, reject) => {
    worker.addEventListener("message", ({ data }: MessageEvent<ScriptUrls>) => {
      worker.terminate();
      resolve(data);
    });
    worker.addEventListener("error", () => {
      reject(new Error("the worker did not load"));
    });
  });
}

describe("a worker of a browser test (docs/dev/workflow/TESTING.md)", () => {
  it("loads the modules it imports in its own script", async () => {
    const { entry, imported } = await scriptUrls();

    expect(imported).toBe(entry);
  });

  it("starts from a script that imports nothing", async () => {
    const { entry } = await scriptUrls();

    const script = await (await fetch(entry)).text();

    expect(script).toContain("postMessage");
    expect(script).not.toMatch(/^\s*import\b(?!\.)/m);
  });
});
