import { describe, expect, it } from "vitest";
import { answerEmbedFocusRequest, detectionPixels } from "./answer-embed-focus";
import { download } from "./answer-focus-requests";
import { embedFocusModels } from "./embed-focus-models";
import cascadeUrl from "./facefinder.bin?url";
import kernelsUrl from "./onnx/object-kernels.wasm?url";
import astronautJpegUrl from "./testing/astronaut-128.jpg?url";
import { landscapePicture } from "./testing/landscape-picture";
import objectNetworkUrl from "./yolox-nano.bin?url";

describe("the picture the embed detects on", () => {
  it("is downsized to the thumbnail bound, keeping its aspect ratio", async () => {
    const pixels = await detectionPixels(await landscapePicture());

    expect(pixels).toMatchObject({ width: 480, height: 320 });
  });
});

describe("what the embed fetches for a picture", () => {
  it("is the face cascade alone when the picture shows a face", async () => {
    const fetched: string[] = [];
    const models = embedFocusModels(
      { cascadeUrl, objectsUrl: objectNetworkUrl, kernelsUrl },
      (url, what) => {
        fetched.push(url);
        return download(url, what);
      },
    );
    const picture = await (await fetch(astronautJpegUrl)).blob();

    const reply = await answerEmbedFocusRequest({ id: 1, kind: "detect", picture }, models);

    expect(reply).toMatchObject({ kind: "found", focus: { kind: "subject", foundBy: "face" } });
    expect(fetched).toEqual([cascadeUrl]);
  });

  it("is nothing when a focus found elsewhere is measured", async () => {
    const fetched: string[] = [];
    const models = embedFocusModels(
      { cascadeUrl, objectsUrl: objectNetworkUrl, kernelsUrl },
      (url, what) => {
        fetched.push(url);
        return download(url, what);
      },
    );
    const display = await landscapePicture();

    const reply = await answerEmbedFocusRequest(
      { id: 1, kind: "measure", display, focus: { kind: "scenery" } },
      models,
    );

    expect(reply).toMatchObject({ kind: "found", focus: { kind: "scenery" } });
    expect(fetched).toEqual([]);
  });
});
