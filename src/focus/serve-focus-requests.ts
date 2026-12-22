// Worker side of `WorkerFocusDetector`, off the main thread; DOM lib's `self` covers what it uses.
import {
  answerFocusRequest,
  loadFocusModels,
  type LoadObjectRunner,
} from "./answer-focus-requests";
import cascadeUrl from "./facefinder.bin?url";
import type { FocusRequest } from "./focus-worker-protocol";
import { postReply } from "./post-reply";
import objectNetworkUrl from "./yolox-nano.bin?url";

/** Answers every focus request this worker receives; the models load once, when it starts. */
export function serveFocusRequests(loadObjectRunner: LoadObjectRunner): void {
  const models = loadFocusModels(
    { cascade: cascadeUrl, objects: objectNetworkUrl },
    loadObjectRunner,
  );
  self.addEventListener("message", (event: MessageEvent<FocusRequest>) => {
    void postReply(
      event.data,
      () => answerFocusRequest(event.data, models),
      (reply) => self.postMessage(reply),
    );
  });
}
