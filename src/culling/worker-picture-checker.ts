import type { CheckReply, CheckRequest } from "./check-worker-protocol";
import {
  PictureCheckError,
  PictureCheckerGoneError,
  type PictureChecker,
  type PictureMeasure,
} from "./picture-checker";
import type { Scheduler } from "../ui-kit/scheduler";
import {
  WorkerRequestClient,
  type ReplyReading,
  type RequestWorker,
} from "../worker-requests/worker-request-client";

/** The part of a `Worker` running `check-worker.ts` that the checker talks to. */
export type CheckWorker = RequestWorker<CheckRequest, CheckReply>;

/** How long the worker may sit without a request before it ends and frees its memory. */
export const CHECK_WORKER_IDLE_END_MS = 30_000;

/** Starts the worker that measures thumbnails off the main thread (ADR-0024). */
export function startCheckWorker(): Worker {
  return new Worker(new URL("./check-worker.ts", import.meta.url), { type: "module" });
}

/** Lazy, idle-ended; a crash or bad reply rejects the pending measures `PictureCheckerGoneError`. */
export class WorkerPictureChecker implements PictureChecker {
  readonly #client: WorkerRequestClient<CheckRequest, CheckReply, PictureMeasure>;

  constructor(startWorker: () => CheckWorker, scheduler: Scheduler) {
    this.#client = new WorkerRequestClient({
      startWorker,
      readReply: readCheckReply,
      goneError: (message) => new PictureCheckerGoneError(message),
      crashMessage: "The check worker crashed; no picture can be checked",
      unreadableReplyMessage:
        "A reply of the check worker could not be read; no picture can be checked",
      idleEnd: { afterMs: CHECK_WORKER_IDLE_END_MS, scheduler },
    });
  }

  measure(thumbnail: Blob): Promise<PictureMeasure> {
    return this.#client.request((id) => ({ id, thumbnail }));
  }
}

function readCheckReply(reply: CheckReply): ReplyReading<PictureMeasure> {
  return reply.kind === "measured"
    ? { kind: "settled", id: reply.id, result: reply.measure }
    : { kind: "failed", id: reply.id, error: new PictureCheckError(reply.message) };
}
