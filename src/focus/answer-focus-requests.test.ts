import { describe, expect, it } from "vitest";
import { loadFocusModels } from "./answer-focus-requests";
import type { OnnxGraph } from "./onnx/onnx-model";

// A cascade header naming trees of depth 2, and no trees.
const CASCADE = [0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0];
// An ONNX model whose graph has no nodes, the input "x" and the output "y".
const MODEL = [0x3a, 10, 0x5a, 3, 0x0a, 1, 0x78, 0x62, 3, 0x0a, 1, 0x79];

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
