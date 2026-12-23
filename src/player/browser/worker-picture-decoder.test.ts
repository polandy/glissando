import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PictureDecodeError,
  WorkerPictureDecoder,
  type DecodeReply,
  type DecodeRequest,
  type PictureDecodeWorker,
} from "./worker-picture-decoder";

/** Stands in for the worker: records requests, replies and fails only when the test says so. */
class FakeDecodeWorker implements PictureDecodeWorker {
  readonly requests: DecodeRequest[] = [];
  onmessage: ((event: MessageEvent<DecodeReply>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;

  postMessage(request: DecodeRequest): void {
    this.requests.push(request);
  }

  reply(reply: DecodeReply): void {
    this.onmessage?.(new MessageEvent("message", { data: reply }));
  }

  answer(index: number): void {
    this.reply({ id: this.requests[index]?.id ?? -1, kind: "decoded", picture: PICTURE });
  }

  terminated = false;

  terminate(): void {
    this.terminated = true;
  }

  crash(): void {
    this.onerror?.(new ErrorEvent("error"));
  }
}

const BYTES = new Blob(["picture"]);
const PICTURE = { width: 1, height: 1, data: new Uint8ClampedArray(4) };

describe("WorkerPictureDecoder", () => {
  it("starts one worker on the first decode and resolves each request with its own reply", async () => {
    const workers: FakeDecodeWorker[] = [];
    const decoder = new WorkerPictureDecoder(() => {
      workers.push(new FakeDecodeWorker());
      return workers[0] as FakeDecodeWorker;
    });

    const first = decoder.decode(BYTES);
    const second = decoder.decode(BYTES);
    const [worker] = workers;
    worker?.reply({ id: worker.requests[1]?.id ?? -1, kind: "decoded", picture: PICTURE });
    worker?.reply({ id: worker.requests[0]?.id ?? -1, kind: "failed", message: "corrupt" });

    expect(workers).toHaveLength(1);
    await expect(second).resolves.toBe(PICTURE);
    await expect(first).rejects.toThrow(new PictureDecodeError("corrupt"));
  });

  it("rejects pending and later decodes once the worker crashed", async () => {
    const worker = new FakeDecodeWorker();
    const decoder = new WorkerPictureDecoder(() => worker);

    const pending = decoder.decode(BYTES);
    worker.crash();

    await expect(pending).rejects.toBeInstanceOf(PictureDecodeError);
    await expect(decoder.decode(BYTES)).rejects.toBeInstanceOf(PictureDecodeError);
    expect(worker.requests).toHaveLength(1);
  });

  it("rejects the decode and every later one when the worker cannot be started", async () => {
    let starts = 0;
    const decoder = new WorkerPictureDecoder(() => {
      starts++;
      throw new DOMException("refused", "SecurityError");
    });

    await expect(decoder.decode(BYTES)).rejects.toBeInstanceOf(PictureDecodeError);
    await expect(decoder.decode(BYTES)).rejects.toBeInstanceOf(PictureDecodeError);
    expect(starts).toBe(1);
  });

  it("keeps the error that stopped the worker from starting as the decode error's cause", async () => {
    const refused = new DOMException("refused", "SecurityError");
    const decoder = new WorkerPictureDecoder(() => {
      throw refused;
    });

    const error: unknown = await decoder.decode(BYTES).catch((rejection: unknown) => rejection);

    expect(error).toBeInstanceOf(PictureDecodeError);
    expect((error as PictureDecodeError).cause).toBe(refused);
  });

  it("keeps a request rejected when its decoded picture arrives late", async () => {
    const worker = new FakeDecodeWorker();
    const decoder = new WorkerPictureDecoder(() => worker);
    const pending = decoder.decode(BYTES);
    worker.onmessageerror?.(new MessageEvent("messageerror"));

    worker.reply({ id: worker.requests[0]?.id ?? -1, kind: "decoded", picture: PICTURE });

    await expect(pending).rejects.toBeInstanceOf(PictureDecodeError);
  });

  it("rejects on dispose what it was decoding", async () => {
    const decoder = new WorkerPictureDecoder(() => new FakeDecodeWorker());
    const pending = decoder.decode(BYTES);

    decoder.dispose();

    await expect(pending).rejects.toBeInstanceOf(PictureDecodeError);
  });

  describe("ending its worker", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    function decoding(count: number) {
      const worker = new FakeDecodeWorker();
      const decoder = new WorkerPictureDecoder(() => worker);
      for (let index = 0; index < count; index++) {
        decoder.decode(BYTES).catch(() => {
          // The end of the decoder rejects it; these cases are about the worker.
        });
      }
      return { worker, decoder };
    }

    it("leaves a worker that is still loading or decoding alone on dispose, and terminates it in a task after its last answer", () => {
      const { worker, decoder } = decoding(2);

      decoder.dispose();
      worker.answer(0);
      vi.runAllTimers();
      expect(worker.terminated).toBe(false);

      worker.answer(1);
      expect(worker.terminated).toBe(false);
      vi.runAllTimers();
      expect(worker.terminated).toBe(true);
    });

    it("terminates a worker with nothing left to decode in a task after dispose", () => {
      const { worker, decoder } = decoding(1);
      worker.answer(0);

      decoder.dispose();
      expect(worker.terminated).toBe(false);
      vi.runAllTimers();

      expect(worker.terminated).toBe(true);
    });

    it("terminates a worker that crashed", () => {
      const { worker } = decoding(1);

      worker.crash();
      vi.runAllTimers();

      expect(worker.terminated).toBe(true);
    });

    it("terminates a disposed worker whose module then fails to load", () => {
      const { worker, decoder } = decoding(1);

      decoder.dispose();
      worker.crash();
      vi.runAllTimers();

      expect(worker.terminated).toBe(true);
    });
  });
});
