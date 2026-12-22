// The embed's focus worker (ADR-0066): its first message names its files; the object network runs on the Rust kernels only.
import { answerFocusRequest, download, loadFocusModels } from "./answer-focus-requests";
import { EMBED_FOCUS_START, type EmbedFocusStart } from "./embed-focus-assets";
import {
  FOCUS_UNAVAILABLE,
  WASM_RUNNER,
  type FocusReply,
  type FocusRequest,
} from "./focus-worker-protocol";
import { loadWasmNetwork, OBJECT_KERNELS } from "./onnx/wasm-runner";
import { postReply } from "./post-reply";

let models: ReturnType<typeof loadFocusModels> | null = null;

function load({ assets }: EmbedFocusStart): ReturnType<typeof loadFocusModels> {
  return loadFocusModels(
    { cascade: assets.cascadeUrl, objects: assets.objectsUrl },
    async (graph) => ({
      kind: WASM_RUNNER,
      network: await loadWasmNetwork(graph, await download(assets.kernelsUrl, OBJECT_KERNELS)),
    }),
  );
}

async function answer(request: FocusRequest): Promise<FocusReply> {
  if (models === null) {
    return {
      id: request.id,
      kind: FOCUS_UNAVAILABLE,
      message: "The focus worker was not told where its files are; post the assets message first",
    };
  }
  return answerFocusRequest(request, models);
}

self.addEventListener("message", (event: MessageEvent<EmbedFocusStart | FocusRequest>) => {
  const message = event.data;
  if (message.kind === EMBED_FOCUS_START) {
    models ??= load(message);
    return;
  }
  void postReply(
    message,
    () => answer(message),
    (reply) => self.postMessage(reply),
  );
});
