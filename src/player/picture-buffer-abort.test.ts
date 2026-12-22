import { describe, expect, it } from "vitest";
import { PictureBuffer, SlideshowLoadError } from "./picture-buffer";
import type { PictureLoader } from "./ports";
import { FakeRenderer, type FakePicture } from "./testing/fakes";

const SOURCES = [["a"], ["b"], ["c"]] as const;

interface PendingLoad {
  resolve(picture: FakePicture): void;
  reject(error: Error): void;
}

/** Records each load's signal; loads complete only when the test says so. */
class SignalRecordingLoader implements PictureLoader<FakePicture> {
  readonly requested: string[] = [];
  readonly released: string[] = [];
  readonly signals = new Map<string, AbortSignal>();
  readonly #pending = new Map<string, PendingLoad>();

  load(src: string, signal: AbortSignal): Promise<FakePicture> {
    this.requested.push(src);
    this.signals.set(src, signal);
    return new Promise((resolve, reject) => this.#pending.set(src, { resolve, reject }));
  }
  release(picture: FakePicture): void {
    this.released.push(picture.src);
  }
  dispose(): void {
    return;
  }
  complete(src: string): void {
    this.#take(src).resolve({ src, width: 1600, height: 900 });
  }
  fail(src: string, error: Error): void {
    this.#take(src).reject(error);
  }
  #take(src: string): PendingLoad {
    const pending = this.#pending.get(src);
    if (pending === undefined) {
      throw new Error(`no pending load for ${src}; requested: ${this.requested.join(", ")}`);
    }
    this.#pending.delete(src);
    return pending;
  }
}

function setUpBuffer() {
  const loader = new SignalRecordingLoader();
  const buffer = new PictureBuffer<FakePicture>(SOURCES, loader, new FakeRenderer(), 0);
  return { loader, buffer };
}

describe("PictureBuffer, aborting loads", () => {
  it("hands every load a signal that stays open while its slide is wanted", async () => {
    const { loader, buffer } = setUpBuffer();

    const kept = buffer.keep([0, 1]);

    expect(loader.signals.get("a")?.aborted).toBe(false);
    expect(loader.signals.get("b")?.aborted).toBe(false);
    loader.complete("a");
    loader.complete("b");
    await kept;
    expect(loader.signals.get("a")?.aborted).toBe(false);
  });

  it("aborts the load of a slide that is no longer wanted before it arrived", () => {
    const { loader, buffer } = setUpBuffer();

    void buffer.keep([0]);
    void buffer.keep([1]);

    expect(loader.signals.get("a")?.aborted).toBe(true);
    expect(loader.signals.get("b")?.aborted).toBe(false);
  });

  it("aborts every running load on clear", () => {
    const { loader, buffer } = setUpBuffer();
    void buffer.keep([0, 1]);

    buffer.clear();

    expect(loader.signals.get("a")?.aborted).toBe(true);
    expect(loader.signals.get("b")?.aborted).toBe(true);
  });

  it("leaves the signal of a loaded slide open when the slide is left behind", async () => {
    const { loader, buffer } = setUpBuffer();
    const kept = buffer.keep([0]);
    loader.complete("a");
    await kept;

    void buffer.keep([1]);

    expect(loader.released).toEqual(["a"]);
    expect(loader.signals.get("a")?.aborted).toBe(false);
  });

  it("releases a picture whose load finished after it was aborted", async () => {
    const { loader, buffer } = setUpBuffer();
    const first = buffer.keep([0]);
    void buffer.keep([1]);

    loader.complete("a");
    await first;

    expect(loader.released).toEqual(["a"]);
    expect(buffer.get(0)).toBeUndefined();
  });

  it("loads a slide again with a fresh signal when it is wanted again after an abort", () => {
    const { loader, buffer } = setUpBuffer();
    void buffer.keep([0]);
    const aborted = loader.signals.get("a");
    void buffer.keep([1]);

    void buffer.keep([0]);

    expect(loader.requested).toEqual(["a", "b", "a"]);
    expect(aborted?.aborted).toBe(true);
    expect(loader.signals.get("a")?.aborted).toBe(false);
  });

  it("does not report an aborted load that rejects", async () => {
    const { loader, buffer } = setUpBuffer();
    const first = buffer.keep([0]);
    void buffer.keep([1]);

    loader.fail("a", new Error("cancelled"));

    await expect(first).resolves.toBeUndefined();
  });

  it("still reports a load that fails while its slide is wanted", async () => {
    const { loader, buffer } = setUpBuffer();
    const kept = buffer.keep([0]);

    loader.fail("a", new Error("404"));

    await expect(kept).rejects.toBeInstanceOf(SlideshowLoadError);
  });
});
