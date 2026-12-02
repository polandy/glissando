import type { Scheduler } from "../ui-kit/scheduler";

/** The part of a `Worker` that a `WorkerRequestClient` talks to. */
export interface RequestWorker<Request, Reply> {
  postMessage(request: Request, transfer: Transferable[]): void;
  onmessage: ((event: MessageEvent<Reply>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onmessageerror: ((event: MessageEvent) => void) | null;
  terminate(): void;
}

/** Ends a worker that has had no pending request for `afterMs`, so its memory is released. */
export interface IdleEnd {
  readonly afterMs: number;
  readonly scheduler: Scheduler;
}

/** What one reply means: an answer or a failure for one request, or the end of the worker. */
export type ReplyReading<Result> =
  | { readonly kind: "settled"; readonly id: number; readonly result: Result }
  | { readonly kind: "failed"; readonly id: number; readonly error: Error }
  | { readonly kind: "gone"; readonly message: string };

export interface WorkerRequestClientOptions<Request, Reply, Result> {
  startWorker(): RequestWorker<Request, Reply>;
  readReply(reply: Reply): ReplyReading<Result>;
  goneError(message: string): Error;
  crashMessage: string;
  unreadableReplyMessage: string;
  idleEnd?: IdleEnd;
}

interface Pending<Result> {
  resolve(result: Result): void;
  reject(error: Error): void;
}

/**
 * Lazy worker, replies by id. A crash or unreadable reply ends the worker and rejects what was
 * pending; the next request starts a fresh one. A worker that says it cannot work at all leaves
 * the client gone for good. `idleEnd` ends an idle worker.
 */
export class WorkerRequestClient<Request, Reply, Result> {
  readonly #options: WorkerRequestClientOptions<Request, Reply, Result>;
  readonly #pending = new Map<number, Pending<Result>>();
  #worker: RequestWorker<Request, Reply> | undefined;
  #gone: Error | undefined;
  #cancelIdleEnd: (() => void) | undefined;
  #nextId = 0;

  constructor(options: WorkerRequestClientOptions<Request, Reply, Result>) {
    this.#options = options;
  }

  /** Set once the worker said it can serve no request at all. */
  get gone(): Error | undefined {
    return this.#gone;
  }

  request(build: (id: number) => Request, transfer: Transferable[] = []): Promise<Result> {
    if (this.#gone) return Promise.reject(this.#gone);
    this.#cancelIdleEnd?.();
    this.#cancelIdleEnd = undefined;
    const id = this.#nextId++;
    const { promise, resolve, reject } = Promise.withResolvers<Result>();
    this.#pending.set(id, { resolve, reject });
    this.#workerStarted().postMessage(build(id), transfer);
    return promise;
  }

  #workerStarted(): RequestWorker<Request, Reply> {
    if (this.#worker) return this.#worker;
    const worker = this.#options.startWorker();
    // Events of a worker already ended must not touch its successor.
    const current = (act: () => void) => () => {
      if (this.#worker === worker) act();
    };
    worker.onmessage = (event) =>
      current(() => this.#settle(this.#options.readReply(event.data)))();
    worker.onerror = current(() => this.#endWorker(this.#options.crashMessage));
    worker.onmessageerror = current(() => this.#endWorker(this.#options.unreadableReplyMessage));
    this.#worker = worker;
    return worker;
  }

  #settle(reading: ReplyReading<Result>): void {
    if (reading.kind === "gone") {
      this.#gone ??= this.#options.goneError(reading.message);
      this.#endWorker(reading.message);
      return;
    }
    const pending = this.#pending.get(reading.id);
    if (pending === undefined) return;
    this.#pending.delete(reading.id);
    if (reading.kind === "settled") pending.resolve(reading.result);
    else pending.reject(reading.error);
    if (this.#pending.size === 0) this.#scheduleIdleEnd();
  }

  #scheduleIdleEnd(): void {
    const idleEnd = this.#options.idleEnd;
    if (idleEnd === undefined) return;
    this.#cancelIdleEnd = idleEnd.scheduler.after(idleEnd.afterMs, () => {
      this.#cancelIdleEnd = undefined;
      this.#terminateWorker();
    });
  }

  #terminateWorker(): void {
    this.#cancelIdleEnd?.();
    this.#cancelIdleEnd = undefined;
    this.#worker?.terminate();
    this.#worker = undefined;
  }

  #endWorker(message: string): void {
    this.#terminateWorker();
    const error = this.#gone ?? this.#options.goneError(message);
    for (const pending of this.#pending.values()) pending.reject(error);
    this.#pending.clear();
  }
}
