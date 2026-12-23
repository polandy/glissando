import type { PictureDecoder, PixelPicture } from "./pixel-loader";

/** Asks the decode worker for one picture; the id pairs it with its reply. */
export interface DecodeRequest {
  readonly id: number;
  readonly bytes: Blob;
}

/** The decode worker's answer to the request with the same id. */
export type DecodeReply =
  | { readonly id: number; readonly kind: "decoded"; readonly picture: PixelPicture }
  | { readonly id: number; readonly kind: "failed"; readonly message: string };

/** The part of a `Worker` running `picture-decode-worker.ts` that the decoder talks to. */
export interface PictureDecodeWorker {
  postMessage(request: DecodeRequest): void;
  onmessage: ((event: MessageEvent<DecodeReply>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onmessageerror: ((event: MessageEvent) => void) | null;
  terminate(): void;
}

/** A picture the browser could not decode, or a decode worker that is gone. */
export class PictureDecodeError extends Error {
  override readonly name = "PictureDecodeError";
}

interface PendingDecode {
  resolve(picture: PixelPicture): void;
  reject(error: Error): void;
}

/**
 * Once the worker fails to start, crashes or is disposed, every decode rejects. The worker itself
 * ends only when it has answered every decode, so never while its module loads: that can take down
 * WebKit's network process (docs/dev/WORKFLOW.md, Testing).
 */
export class WorkerPictureDecoder implements PictureDecoder {
  readonly #startWorker: () => PictureDecodeWorker;
  readonly #pending = new Map<number, PendingDecode>();
  #worker: PictureDecodeWorker | undefined;
  #gone: PictureDecodeError | undefined;
  #nextId = 0;

  constructor(startWorker: () => PictureDecodeWorker) {
    this.#startWorker = startWorker;
  }

  decode(bytes: Blob): Promise<PixelPicture> {
    if (this.#gone) return Promise.reject(this.#gone);
    const id = this.#nextId++;
    const { promise, resolve, reject } = Promise.withResolvers<PixelPicture>();
    this.#pending.set(id, { resolve, reject });
    let worker: PictureDecodeWorker;
    try {
      worker = this.#workerStarted();
    } catch (error: unknown) {
      this.#goneWith("The picture decode worker could not be started", { cause: error });
      return promise;
    }
    worker.postMessage({ id, bytes });
    return promise;
  }

  dispose(): void {
    this.#goneWith("The picture decoder was disposed");
  }

  #workerStarted(): PictureDecodeWorker {
    if (this.#worker) return this.#worker;
    const worker = this.#startWorker();
    worker.onmessage = (event) => this.#settle(event.data);
    worker.onerror = () => this.#failedWith("The picture decode worker crashed");
    worker.onmessageerror = () =>
      this.#failedWith("A decoded picture could not be read from the picture decode worker");
    this.#worker = worker;
    return worker;
  }

  #settle(reply: DecodeReply): void {
    const pending = this.#pending.get(reply.id);
    this.#pending.delete(reply.id);
    // Settling a request already rejected does nothing.
    if (reply.kind === "failed") pending?.reject(new PictureDecodeError(reply.message));
    else pending?.resolve(reply.picture);
    if (this.#gone) this.#endIdleWorker();
  }

  /** The worker answers nothing more, so nothing is left to wait for. */
  #failedWith(message: string): void {
    this.#goneWith(message);
    this.#pending.clear();
    this.#endIdleWorker();
  }

  #goneWith(message: string, options?: ErrorOptions): void {
    this.#gone ??= new PictureDecodeError(message, options);
    for (const pending of this.#pending.values()) pending.reject(this.#gone);
    this.#endIdleWorker();
  }

  #endIdleWorker(): void {
    if (this.#pending.size > 0) return;
    const worker = this.#worker;
    this.#worker = undefined;
    // In a later task, so that a worker is never ended from inside its own message.
    if (worker) setTimeout(() => worker.terminate(), 0);
  }
}
