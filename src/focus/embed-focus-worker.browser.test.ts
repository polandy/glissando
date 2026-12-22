import { afterEach, describe, expect, it } from "vitest";
import type { EmbedFocusStart } from "./embed-focus-assets";
import cascadeUrl from "./facefinder.bin?url";
import type { FocusReply, FocusRequest } from "./focus-worker-protocol";
import kernelsUrl from "./onnx/object-kernels.wasm?url";
import astronautJpegUrl from "./testing/astronaut-128.jpg?url";
import chelseaJpegUrl from "./testing/chelsea-160.jpg?url";
import objectNetworkUrl from "./yolox-nano.bin?url";

const absolute = (url: string): string => new URL(url, location.href).href;

const FILES: EmbedFocusStart = {
  kind: "assets",
  assets: {
    cascadeUrl: absolute(cascadeUrl),
    objectsUrl: absolute(objectNetworkUrl),
    kernelsUrl: absolute(kernelsUrl),
  },
};

async function thumbnail(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}

/** A URL whose fetch rejects in every engine, without the network. */
function revokedUrl(): string {
  const url = URL.createObjectURL(new Blob([]));
  URL.revokeObjectURL(url);
  return url;
}

const workers: Worker[] = [];

function startWorker(start?: EmbedFocusStart): Worker {
  const worker = new Worker(new URL("./embed-focus-worker.ts", import.meta.url), {
    type: "module",
  });
  workers.push(worker);
  if (start !== undefined) worker.postMessage(start);
  return worker;
}

/** Sends one raw request and resolves with the reply that carries its id. */
function ask(worker: Worker, request: FocusRequest): Promise<FocusReply> {
  return new Promise((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<FocusReply>) => {
      if (event.data.id === request.id) resolve(event.data);
    };
    worker.onerror = () => reject(new Error("The focus worker crashed"));
    worker.postMessage(request);
  });
}

async function detect(worker: Worker, pictureUrl: string): Promise<FocusReply> {
  return ask(worker, { id: 1, kind: "detect", thumbnail: await thumbnail(pictureUrl) });
}

afterEach(() => {
  for (const worker of workers.splice(0)) worker.terminate();
});

describe("the embed's focus worker", () => {
  it("finds the face in a portrait thumbnail with the files it was told", async () => {
    const reply = await detect(startWorker(FILES), astronautJpegUrl);

    expect(reply).toMatchObject({ kind: "found", focus: { kind: "subject" } });
  });

  it("finds the object in a thumbnail without a face on the Rust kernels", async () => {
    const worker = startWorker(FILES);

    const reply = await detect(worker, chelseaJpegUrl);
    const runner = await ask(worker, { id: 2, kind: "runner" });

    expect(reply).toMatchObject({ kind: "found", focus: { kind: "subject" } });
    expect(runner).toMatchObject({ kind: "runner", runner: "wasm" });
  });

  it("answers unavailable to a request that comes before its files are named", async () => {
    const reply = await detect(startWorker(), astronautJpegUrl);

    expect(reply).toEqual({
      id: 1,
      kind: "unavailable",
      message: "The focus worker was not told where its files are; post the assets message first",
    });
  });

  it("answers unavailable when a model file does not load", async () => {
    const worker = startWorker({
      kind: "assets",
      assets: { ...FILES.assets, cascadeUrl: revokedUrl() },
    });

    const reply = await detect(worker, astronautJpegUrl);

    expect(reply).toMatchObject({ id: 1, kind: "unavailable" });
  });
});
