import { describe, expect, it } from "vitest";
import { loadFocusModels } from "./answer-focus-requests";
import type { OnnxGraph } from "./onnx/onnx-model";
import { TINY_CASCADE as CASCADE, TINY_MODEL as MODEL } from "./testing/tiny-model-files";

const dataUrl = (bytes: number[]) =>
  `data:application/octet-stream;base64,${btoa(String.fromCharCode(...bytes))}`;

const network = () => {
  throw new Error("not run");
};

describe("loadFocusModels", () => {
  it("loads the face cascade and the object network from the URLs it is given", async () => {
    const graphs: OnnxGraph[] = [];

    const models = await loadFocusModels(
      { cascade: dataUrl(CASCADE), objects: dataUrl(MODEL) },
      async (graph) => {
        graphs.push(graph);
        return { kind: "wasm", network };
      },
    );

    expect(graphs).toMatchObject([{ inputName: "x", outputName: "y" }]);
    expect(models.objects).toBe(network);
    expect(models.runner).toBe("wasm");
    expect(models.cascade).toBeTypeOf("function");
  });

  it("fails on a face cascade URL whose file is cut short", async () => {
    const models = loadFocusModels(
      { cascade: dataUrl([0]), objects: dataUrl(MODEL) },
      async () => ({ kind: "wasm", network }),
    );

    await expect(models).rejects.toThrow(RangeError);
  });
});
