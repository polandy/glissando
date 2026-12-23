import { afterEach, describe, expect, it } from "vitest";
import type { EmbedFocusStart } from "./embed-focus-assets";
import cascadeUrl from "./facefinder.bin?url";
import type { EmbedFocusRequest, FocusReply } from "./focus-worker-protocol";
import kernelsUrl from "./onnx/object-kernels.wasm?url";
import { screenSharpness } from "./screen-sharpness";
import astronautJpegUrl from "./testing/astronaut-128.jpg?url";
import chelseaJpegUrl from "./testing/chelsea-160.jpg?url";
import { landscapePicture } from "./testing/landscape-picture";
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

async function pictureAt(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}

/** A URL whose fetch rejects in every engine, without the network. */
function revokedUrl(): string {
  const url = URL.createObjectURL(new Blob([]));
  URL.revokeObjectURL(url);
  return url;
}

/** Kernels that do not compile, as under a host CSP without 'wasm-unsafe-eval'. */
const REFUSED_KERNELS: EmbedFocusStart = {
  kind: "assets",
  assets: { ...FILES.assets, kernelsUrl: absolute(cascadeUrl) },
};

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
function ask(worker: Worker, request: EmbedFocusRequest): Promise<FocusReply> {
  return new Promise((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<FocusReply>) => {
      if (event.data.id === request.id) resolve(event.data);
    };
    worker.onerror = () => reject(new Error("The focus worker crashed"));
    worker.postMessage(request);
  });
}

async function detect(worker: Worker, picture: Blob): Promise<FocusReply> {
  return ask(worker, { id: 1, kind: "detect", picture });
}

afterEach(() => {
  for (const worker of workers.splice(0)) worker.terminate();
});

describe("the embed's focus worker", () => {
  it("finds the face in a portrait with the files it was told", async () => {
    const reply = await detect(startWorker(FILES), await pictureAt(astronautJpegUrl));

    expect(reply).toMatchObject({ kind: "found", focus: { kind: "subject", foundBy: "face" } });
  });

  it("finds the object in a picture without a face on the Rust kernels", async () => {
    const worker = startWorker(FILES);

    const reply = await detect(worker, await pictureAt(chelseaJpegUrl));
    const runner = await ask(worker, { id: 2, kind: "runner" });

    expect(reply).toMatchObject({ kind: "found", focus: { kind: "subject", foundBy: "object" } });
    expect(runner).toMatchObject({ kind: "runner", runner: "wasm" });
  });

  it("measures sharpness on screen on the picture it was handed, not its thumbnail", async () => {
    const picture = await landscapePicture();

    const reply = await detect(startWorker(FILES), picture);

    if (reply.kind !== "found") throw new Error(`The reply is ${reply.kind}`);
    expect(reply.focus.sharpness).toBe(await screenSharpness(picture, reply.focus));
  });

  it("still finds faces and scenery when the kernels are refused, and says why", async () => {
    const worker = startWorker(REFUSED_KERNELS);

    const face = await detect(worker, await pictureAt(astronautJpegUrl));
    const scenery = await detect(worker, await landscapePicture());

    expect(face).toMatchObject({ kind: "found", focus: { kind: "subject", foundBy: "face" } });
    expect(face).not.toHaveProperty("objectsSkipped");
    expect(scenery).toMatchObject({
      kind: "found",
      focus: { kind: "scenery" },
      // Each engine words its refusal to compile differently.
      objectsSkipped: expect.stringMatching(/./),
    });
  });

  it("answers that there is no runner when the kernels are refused", async () => {
    const reply = await ask(startWorker(REFUSED_KERNELS), { id: 1, kind: "runner" });

    expect(reply).toMatchObject({ kind: "unavailable" });
  });

  it("answers unavailable to a request that comes before its files are named", async () => {
    const reply = await detect(startWorker(), await pictureAt(astronautJpegUrl));

    expect(reply).toEqual({
      id: 1,
      kind: "unavailable",
      message: "The focus worker was not told where its files are; post the assets message first",
    });
  });

  it("answers unavailable when the face cascade does not load", async () => {
    const worker = startWorker({
      kind: "assets",
      assets: { ...FILES.assets, cascadeUrl: revokedUrl() },
    });

    const reply = await detect(worker, await pictureAt(astronautJpegUrl));

    expect(reply).toMatchObject({ id: 1, kind: "unavailable" });
  });

  it("measures a focus found elsewhere on a worker whose model files cannot load", async () => {
    const worker = startWorker({
      kind: "assets",
      assets: {
        cascadeUrl: revokedUrl(),
        objectsUrl: revokedUrl(),
        kernelsUrl: revokedUrl(),
      },
    });
    const picture = await landscapePicture();
    const focus = { kind: "scenery" } as const;

    const reply = await ask(worker, { id: 1, kind: "measure", display: picture, focus });

    if (reply.kind !== "found") throw new Error(`The reply is ${reply.kind}`);
    expect(reply.focus.sharpness).toBe(await screenSharpness(picture, reply.focus));
    expect(reply).not.toHaveProperty("objectsSkipped");
  });

  it("answers failed for a file that is no picture", async () => {
    const reply = await detect(startWorker(FILES), new Blob(["no picture"]));

    expect(reply.kind).toBe("failed");
  });
});
