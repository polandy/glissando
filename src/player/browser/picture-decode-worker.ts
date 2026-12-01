// Decodes pictures off the main thread for `WorkerPictureDecoder` (ADR-0014).
import { pixelsOf } from "./bitmap-pixels";
import type { DecodeReply, DecodeRequest } from "./worker-picture-decoder";

self.addEventListener("message", (event: MessageEvent<DecodeRequest>) => {
  void decode(event.data);
});

async function decode({ id, bytes }: DecodeRequest): Promise<void> {
  let reply: DecodeReply;
  try {
    const picture = pixelsOf(await createImageBitmap(bytes, { imageOrientation: "from-image" }));
    reply = { id, kind: "decoded", picture };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    self.postMessage({ id, kind: "failed", message } satisfies DecodeReply);
    return;
  }
  self.postMessage(reply, { transfer: [reply.picture.data.buffer] });
}
