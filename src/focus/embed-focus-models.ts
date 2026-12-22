// The embed's models, each fetched when a picture first needs it (ADR-0066).
import { FACE_CASCADE, OBJECT_NETWORK } from "./answer-focus-requests";
import type { EmbedFocusStart } from "./embed-focus-assets";
import type { ObjectNetwork } from "./object-focus";
import { parseOnnx } from "./onnx/onnx-model";
import { loadWasmNetwork, OBJECT_KERNELS } from "./onnx/wasm-runner";
import { type Cascade, unpackCascade } from "./pico";
import { messageOf } from "./post-reply";

export type FetchFile = (url: string, what: string) => Promise<ArrayBuffer>;

export const OBJECT_STEP = { ready: "ready", skipped: "skipped" } as const;

export type ObjectStep =
  | { readonly kind: typeof OBJECT_STEP.ready; readonly network: ObjectNetwork }
  | { readonly kind: typeof OBJECT_STEP.skipped; readonly reason: string };

export interface EmbedFocusModels {
  cascade(): Promise<Cascade>;
  /** Never rejects: a failure skips the object step, faces and scenery remain. */
  objects(): Promise<ObjectStep>;
}

export function embedFocusModels(
  { cascadeUrl, objectsUrl, kernelsUrl }: EmbedFocusStart["assets"],
  fetchFile: FetchFile,
): EmbedFocusModels {
  let cascade: Promise<Cascade> | null = null;
  let objects: Promise<ObjectStep> | null = null;

  const loadCascade = async () =>
    unpackCascade(new Int8Array(await fetchFile(cascadeUrl, FACE_CASCADE)));

  async function loadObjects(): Promise<ObjectStep> {
    try {
      const kernels = await fetchFile(kernelsUrl, OBJECT_KERNELS);
      // Refused kernels (CSP, no SIMD) must show before the large network is downloaded.
      await WebAssembly.compile(kernels);
      const graph = parseOnnx(new Uint8Array(await fetchFile(objectsUrl, OBJECT_NETWORK)));
      return { kind: OBJECT_STEP.ready, network: await loadWasmNetwork(graph, kernels) };
    } catch (error) {
      return { kind: OBJECT_STEP.skipped, reason: messageOf(error) };
    }
  }

  return {
    cascade: () => (cascade ??= loadCascade()),
    objects: () => (objects ??= loadObjects()),
  };
}
