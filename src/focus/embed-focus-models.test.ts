import { describe, expect, it } from "vitest";
import { embedFocusModels } from "./embed-focus-models";
import { EMPTY_WASM, TINY_CASCADE, TINY_MODEL } from "./testing/tiny-model-files";

const ASSETS = { cascadeUrl: "cascade", objectsUrl: "objects", kernelsUrl: "kernels" };
const NOT_WASM = [1, 2, 3];

function host(files: Record<string, number[]>) {
  const fetched: string[] = [];
  const models = embedFocusModels(ASSETS, async (url) => {
    fetched.push(url);
    const bytes = files[url];
    if (bytes === undefined) throw new Error(`${url} did not load`);
    return new Uint8Array(bytes).buffer;
  });
  return { fetched, models };
}

const ALL_FILES = { cascade: TINY_CASCADE, objects: TINY_MODEL, kernels: EMPTY_WASM };

describe("the embed's focus models", () => {
  it("fetches nothing until a model is asked for", () => {
    expect(host(ALL_FILES).fetched).toEqual([]);
  });

  it("fetches the face cascade alone, once, for the faces", async () => {
    const { fetched, models } = host(ALL_FILES);

    await models.cascade();
    await models.cascade();

    expect(fetched).toEqual(["cascade"]);
  });

  it("skips the object step and leaves the network on the host when the kernels are refused", async () => {
    const { fetched, models } = host({ ...ALL_FILES, kernels: NOT_WASM });

    const step = await models.objects();

    expect(step).toEqual({ kind: "skipped", reason: expect.stringContaining("WebAssembly") });
    expect(fetched).toEqual(["kernels"]);
  });

  it("does not try a failed object step again", async () => {
    const { fetched, models } = host({ ...ALL_FILES, kernels: NOT_WASM });

    await models.objects();
    const again = await models.objects();

    expect(again.kind).toBe("skipped");
    expect(fetched).toEqual(["kernels"]);
  });

  it("does not fetch a face cascade that failed again", async () => {
    const { fetched, models } = host({ objects: TINY_MODEL, kernels: EMPTY_WASM });

    await expect(models.cascade()).rejects.toThrow("cascade did not load");
    await expect(models.cascade()).rejects.toThrow("cascade did not load");

    expect(fetched).toEqual(["cascade"]);
  });

  it("skips the object step when the object network does not load", async () => {
    const { models } = host({ cascade: TINY_CASCADE, kernels: EMPTY_WASM });

    expect(await models.objects()).toEqual({ kind: "skipped", reason: "objects did not load" });
  });
});
