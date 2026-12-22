// Rust kernels where the engine has WebAssembly SIMD, the TypeScript runner otherwise (ADR-0060).
import { chooseObjectRunner } from "./onnx/object-runner";
import kernelsUrl from "./onnx/object-kernels.wasm?url";
import { supportsWasmSimd } from "./onnx/wasm-simd";
import { loadWasmNetwork, OBJECT_KERNELS } from "./onnx/wasm-runner";
import { download } from "./answer-focus-requests";
import { serveFocusRequests } from "./serve-focus-requests";

serveFocusRequests(async (graph) => {
  const runner = await chooseObjectRunner(graph, {
    simdSupported: supportsWasmSimd(),
    loadWasm: async (walk) => loadWasmNetwork(walk, await download(kernelsUrl, OBJECT_KERNELS)),
  });
  if (runner.kind === "js") console.warn(`The object network runs on TypeScript: ${runner.reason}`);
  return runner;
});
