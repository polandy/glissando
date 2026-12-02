import { describe, expect, it } from "vitest";
import { FakeScheduler } from "../ui-kit/testing/fake-scheduler";
import type { CheckReply, CheckRequest } from "./check-worker-protocol";
import { PictureCheckError, PictureCheckerGoneError, type PictureMeasure } from "./picture-checker";
import {
  CHECK_WORKER_IDLE_END_MS,
  WorkerPictureChecker,
  type CheckWorker,
} from "./worker-picture-checker";

const MEASURE: PictureMeasure = { sharpness: 420, hash: 0xf0f0n };

/** Stands in for the worker: records requests, replies and fails only when the test says so. */
class FakeCheckWorker implements CheckWorker {
  readonly requests: CheckRequest[] = [];
  onmessage: ((event: MessageEvent<CheckReply>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;

  terminated = false;

  postMessage(request: CheckRequest): void {
    this.requests.push(request);
  }

  terminate(): void {
    this.terminated = true;
  }

  reply(reply: CheckReply): void {
    this.onmessage?.(new MessageEvent("message", { data: reply }));
  }

  idAt(index: number): number {
    const request = this.requests[index];
    if (request === undefined) throw new Error(`no request ${index}; ${this.requests.length} sent`);
    return request.id;
  }
}

function checkerWithFakeWorker(): {
  checker: WorkerPictureChecker;
  workers: FakeCheckWorker[];
  scheduler: FakeScheduler;
} {
  const workers: FakeCheckWorker[] = [];
  const scheduler = new FakeScheduler();
  const checker = new WorkerPictureChecker(() => {
    const worker = new FakeCheckWorker();
    workers.push(worker);
    return worker;
  }, scheduler);
  return { checker, workers, scheduler };
}

function onlyWorker(workers: readonly FakeCheckWorker[]): FakeCheckWorker {
  expect(workers).toHaveLength(1);
  const [worker] = workers;
  if (worker === undefined) throw new Error("no worker started");
  return worker;
}

describe("WorkerPictureChecker", () => {
  it("starts no worker before the first measurement", () => {
    expect(checkerWithFakeWorker().workers).toHaveLength(0);
  });

  it("sends the thumbnail to one worker and resolves each measurement with its own reply", async () => {
    const { checker, workers } = checkerWithFakeWorker();
    const thumbnail = new Blob(["first"]);
    const first = checker.measure(thumbnail);
    const second = checker.measure(new Blob(["second"]));
    const worker = onlyWorker(workers);

    worker.reply({ id: worker.idAt(1), kind: "measured", measure: { sharpness: 1, hash: 1n } });
    worker.reply({ id: worker.idAt(0), kind: "measured", measure: MEASURE });

    expect(worker.requests[0]?.thumbnail).toBe(thumbnail);
    await expect(first).resolves.toEqual(MEASURE);
    await expect(second).resolves.toEqual({ sharpness: 1, hash: 1n });
  });

  it("rejects a thumbnail the worker could not measure, and goes on with the next", async () => {
    const { checker, workers } = checkerWithFakeWorker();
    const failing = checker.measure(new Blob(["not a picture"]));
    const worker = onlyWorker(workers);
    worker.reply({ id: worker.idAt(0), kind: "failed", message: "undecodable" });
    const next = checker.measure(new Blob(["picture"]));
    worker.reply({ id: worker.idAt(1), kind: "measured", measure: MEASURE });

    await expect(failing).rejects.toThrow(PictureCheckError);
    await expect(next).resolves.toEqual(MEASURE);
  });

  it("rejects the pending measurement when the worker crashes and measures on with a fresh one", async () => {
    const { checker, workers } = checkerWithFakeWorker();
    const pending = checker.measure(new Blob(["picture"]));

    workers[0]?.onerror?.(new ErrorEvent("error"));

    await expect(pending).rejects.toThrow(PictureCheckerGoneError);
    expect(workers[0]?.terminated).toBe(true);
    const later = checker.measure(new Blob(["later"]));
    workers[1]?.reply({ id: workers[1].idAt(0), kind: "measured", measure: MEASURE });
    await expect(later).resolves.toEqual(MEASURE);
  });

  it("rejects the pending measurement when a reply cannot be read", async () => {
    const { checker, workers } = checkerWithFakeWorker();
    const pending = checker.measure(new Blob(["picture"]));

    onlyWorker(workers).onmessageerror?.(new MessageEvent("messageerror"));

    await expect(pending).rejects.toThrow(PictureCheckerGoneError);
  });

  it("ends the worker once it has been idle", async () => {
    const { checker, workers, scheduler } = checkerWithFakeWorker();
    const measured = checker.measure(new Blob(["picture"]));
    const worker = onlyWorker(workers);
    worker.reply({ id: worker.idAt(0), kind: "measured", measure: MEASURE });
    await measured;

    scheduler.advance(CHECK_WORKER_IDLE_END_MS);

    expect(worker.terminated).toBe(true);
  });
});
