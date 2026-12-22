// The embed's focus worker (ADR-0066): its first message names its files; the object network runs on the Rust kernels only.
import { answerEmbedFocusRequest } from "./answer-embed-focus";
import { download } from "./answer-focus-requests";
import { EMBED_FOCUS_START, type EmbedFocusStart } from "./embed-focus-assets";
import { embedFocusModels, type EmbedFocusModels } from "./embed-focus-models";
import {
  FOCUS_UNAVAILABLE,
  type EmbedFocusRequest,
  type FocusReply,
} from "./focus-worker-protocol";
import { postReply } from "./post-reply";

let models: EmbedFocusModels | null = null;

async function answer(request: EmbedFocusRequest): Promise<FocusReply> {
  if (models === null) {
    return {
      id: request.id,
      kind: FOCUS_UNAVAILABLE,
      message: "The focus worker was not told where its files are; post the assets message first",
    };
  }
  return answerEmbedFocusRequest(request, models);
}

self.addEventListener("message", (event: MessageEvent<EmbedFocusStart | EmbedFocusRequest>) => {
  const message = event.data;
  if (message.kind === EMBED_FOCUS_START) {
    models ??= embedFocusModels(message.assets, download);
    return;
  }
  void postReply(
    message,
    () => answer(message),
    (reply) => self.postMessage(reply),
  );
});
