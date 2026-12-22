/** The smallest model files that parse, as bytes. */

// A cascade header naming trees of depth 2, and no trees.
export const TINY_CASCADE = [0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0];
// An ONNX model whose graph has no nodes, the input "x" and the output "y".
export const TINY_MODEL = [0x3a, 10, 0x5a, 3, 0x0a, 1, 0x78, 0x62, 3, 0x0a, 1, 0x79];
// A WebAssembly module with nothing in it: it compiles.
export const EMPTY_WASM = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
