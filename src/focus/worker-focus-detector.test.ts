import { describe, expect, it } from "vitest";
import { FocusDetectorGoneError } from "../library/focus-detector";
import type { PictureFocus } from "../library/picture-focus";
import { FakeScheduler } from "../ui-kit/testing/fake-scheduler";
import type { FocusReply, FocusRequest } from "./focus-worker-protocol";
import {
  FOCUS_WORKER_IDLE_END_MS,
  FocusDetectionError,
  WorkerFocusDetector,
  type FocusWorker,
} from "./worker-focus-detector";

const FACE: PictureFocus = {
  kind: "subject",
  box: { x: 0.1, y: 0.2, width: 0.3, height: 0.3 },
  foundBy: "face",
};
const NONE: PictureFocus = { kind: "none" };

/** Stands in for the worker: records requests, replies and fails only when the test says so. */
class FakeFocusWorker implements FocusWorker {
  readonly requests: FocusRequest[] = [];
  onmessage: ((event: MessageEvent<FocusReply>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  terminated = false;

  postMessage(request: FocusRequest): void {
    this.requests.push(request);
  }

  terminate(): void {
    this.terminated = true;
  }

  reply(reply: FocusReply): void {
    this.onmessage?.(new MessageEvent("message", { data: reply }));
  }

  answer(index: number, focus: PictureFocus): void {
    this.reply({ id: this.requestAt(index).id, kind: "found", focus });
  }

  crash(): void {
    this.onerror?.(new ErrorEvent("error"));
  }

  /** A reply that could not be deserialised on its way to the detector. */
  garble(): void {
    this.onmessageerror?.(new MessageEvent("messageerror"));
  }

  requestAt(index: number): FocusRequest {
    const request = this.requests[index];
    if (request === undefined) throw new Error(`no request ${index}; ${this.requests.length} sent`);
    return request;
  }
}

function detectorWithFakeWorker(): {
  detector: WorkerFocusDetector;
  workers: FakeFocusWorker[];
  scheduler: FakeScheduler;
} {
  const workers: FakeFocusWorker[] = [];
  const scheduler = new FakeScheduler();
  const detector = new WorkerFocusDetector(() => {
    const worker = new FakeFocusWorker();
    workers.push(worker);
    return worker;
  }, scheduler);
  return { detector, workers, scheduler };
}

describe("WorkerFocusDetector", () => {
  it("starts no worker before the first detection", () => {
    const { workers } = detectorWithFakeWorker();

    expect(workers).toHaveLength(0);
  });

  it("sends the thumbnail to the worker and resolves with its answer", async () => {
    const { detector, workers } = detectorWithFakeWorker();
    const thumbnail = new Blob(["thumbnail"]);

    const detection = detector.detect(thumbnail);
    const [worker] = workers;
    expect(worker?.requestAt(0)).toEqual({ id: expect.any(Number), kind: "detect", thumbnail });
    worker?.answer(0, FACE);

    await expect(detection).resolves.toEqual(FACE);
  });

  it("sends the display rendition beside the thumbnail, when there is one", () => {
    const { detector, workers } = detectorWithFakeWorker();
    const display = new Blob(["display"]);

    void detector.detect(new Blob(["thumbnail"]));
    void detector.detect(new Blob(["thumbnail"]), display);
    const [worker] = workers;

    expect(worker?.requestAt(0)).not.toHaveProperty("display");
    expect(worker?.requestAt(1)).toMatchObject({ kind: "detect", display });
  });

  it("asks the worker to measure a known focus on the display, and resolves with its answer", async () => {
    const { detector, workers } = detectorWithFakeWorker();
    const display = new Blob(["display"]);

    const measuring = detector.measure(display, FACE);
    const [worker] = workers;
    expect(worker?.requestAt(0)).toEqual({
      id: expect.any(Number),
      kind: "measure",
      display,
      focus: FACE,
    });
    worker?.answer(0, { ...FACE, sharpness: 30 });

    await expect(measuring).resolves.toEqual({ ...FACE, sharpness: 30 });
  });

  it("runs every detection in one worker", async () => {
    const { detector, workers } = detectorWithFakeWorker();

    const first = detector.detect(new Blob(["a"]));
    const second = detector.detect(new Blob(["b"]));
    workers[0]?.answer(0, NONE);
    workers[0]?.answer(1, NONE);
    await Promise.all([first, second]);

    expect(workers).toHaveLength(1);
    expect(workers[0]?.requests).toHaveLength(2);
  });

  it("ends its idle worker, releasing the network's memory, and starts a fresh one when asked again", async () => {
    const { detector, workers, scheduler } = detectorWithFakeWorker();
    const first = detector.detect(new Blob(["a"]));
    workers[0]?.answer(0, FACE);
    await first;

    scheduler.advance(FOCUS_WORKER_IDLE_END_MS - 1);
    expect(workers[0]?.terminated).toBe(false);
    scheduler.advance(1);
    expect(workers[0]?.terminated).toBe(true);
    const second = detector.detect(new Blob(["b"]));
    workers[1]?.answer(0, NONE);

    await expect(second).resolves.toEqual(NONE);
  });

  it("matches replies to requests by id, whatever order they arrive in", async () => {
    const { detector, workers } = detectorWithFakeWorker();
    const first = detector.detect(new Blob(["a"]));
    const second = detector.detect(new Blob(["b"]));

    workers[0]?.answer(1, NONE);
    workers[0]?.answer(0, FACE);

    await expect(first).resolves.toEqual(FACE);
    await expect(second).resolves.toEqual(NONE);
  });

  it("rejects the one detection the worker reports as failed", async () => {
    const { detector, workers } = detectorWithFakeWorker();
    const broken = detector.detect(new Blob(["not a picture"]));
    const fine = detector.detect(new Blob(["picture"]));
    const worker = workers[0];

    worker?.reply({ id: worker.requestAt(0).id, kind: "failed", message: "cannot decode" });
    worker?.answer(1, FACE);

    await expect(broken).rejects.toThrow(FocusDetectionError);
    await expect(broken).rejects.toThrow("cannot decode");
    await expect(fine).resolves.toEqual(FACE);
  });

  it("rejects every pending detection when the worker crashes", async () => {
    const { detector, workers } = detectorWithFakeWorker();
    const first = detector.detect(new Blob(["a"]));
    const second = detector.detect(new Blob(["b"]));

    workers[0]?.crash();

    await expect(first).rejects.toThrow(FocusDetectorGoneError);
    await expect(second).rejects.toThrow(FocusDetectorGoneError);
  });

  it("serves a detection after a crash with a fresh worker, never asking the dead one", async () => {
    const { detector, workers } = detectorWithFakeWorker();
    const before = detector.detect(new Blob(["a"]));
    workers[0]?.crash();
    await expect(before).rejects.toThrow(FocusDetectorGoneError);

    const after = detector.detect(new Blob(["b"]));
    workers[1]?.answer(0, FACE);

    await expect(after).resolves.toEqual(FACE);
    expect(workers[0]?.terminated).toBe(true);
    expect(workers[0]?.requests).toHaveLength(1);
  });

  it("rejects every pending detection and starts a fresh worker when a reply cannot be read", async () => {
    const { detector, workers } = detectorWithFakeWorker();
    const first = detector.detect(new Blob(["a"]));
    const second = detector.detect(new Blob(["b"]));

    workers[0]?.garble();

    await expect(first).rejects.toThrow(FocusDetectorGoneError);
    await expect(second).rejects.toThrow(FocusDetectorGoneError);
    const third = detector.detect(new Blob(["c"]));
    workers[1]?.answer(0, FACE);
    await expect(third).resolves.toEqual(FACE);
    expect(workers[0]?.requests).toHaveLength(2);
  });

  it("is gone once the worker says it cannot detect at all, asking it nothing more", async () => {
    const { detector, workers } = detectorWithFakeWorker();
    const first = detector.detect(new Blob(["a"]));
    const second = detector.detect(new Blob(["b"]));
    const worker = workers[0];

    worker?.reply({
      id: worker.requestAt(0).id,
      kind: "unavailable",
      message: "the face cascade did not load",
    });

    await expect(first).rejects.toThrow(FocusDetectorGoneError);
    await expect(first).rejects.toThrow("the face cascade did not load");
    await expect(second).rejects.toThrow(FocusDetectorGoneError);
    await expect(detector.detect(new Blob(["c"]))).rejects.toThrow(FocusDetectorGoneError);
    expect(worker?.requests).toHaveLength(2);
  });
});
