// What a focus worker answers; its entry names the model URLs.
import type { PictureFocus } from "../library/picture-focus";
import { detectFocus, type FocusModels } from "./detect-focus";
import {
  FOCUS_REPLY,
  FOCUS_REQUEST,
  type FocusReply,
  type FocusRequest,
  type FocusRunnerKind,
} from "./focus-worker-protocol";
import type { RgbaImage } from "./object-focus";
import type { ObjectRunner } from "./onnx/object-runner";
import { parseOnnx, type OnnxGraph } from "./onnx/onnx-model";
import { unpackCascade } from "./pico";
import { messageOf } from "./post-reply";
import { screenSharpness } from "./screen-sharpness";

export const FACE_CASCADE = "face cascade";
export const OBJECT_NETWORK = "object network";

/** Builds what runs the parsed object network: the Rust kernels or the TypeScript runner (ADR-0060). */
export type LoadObjectRunner = (graph: OnnxGraph) => Promise<ObjectRunner>;

export async function answerFocusRequest(
  request: FocusRequest,
  models: Promise<LoadedModels>,
): Promise<FocusReply> {
  const { id } = request;
  if (request.kind === FOCUS_REQUEST.runner) {
    return runnerReply(id, models);
  }
  if (request.kind === FOCUS_REQUEST.measure) {
    return found(id, request.focus, request.display);
  }
  let loaded: LoadedModels;
  try {
    loaded = await models;
  } catch (error) {
    return { id, kind: FOCUS_REPLY.unavailable, message: messageOf(error) };
  }
  let focus: PictureFocus;
  try {
    focus = detectFocus(await pixelsOf(request.thumbnail), loaded);
  } catch (error) {
    return { id, kind: FOCUS_REPLY.failed, message: messageOf(error) };
  }
  return found(id, focus, request.display);
}

async function runnerReply(id: number, models: Promise<LoadedModels>): Promise<FocusReply> {
  try {
    return { id, kind: FOCUS_REPLY.runner, runner: (await models).runner };
  } catch (error) {
    return { id, kind: FOCUS_REPLY.unavailable, message: messageOf(error) };
  }
}

/** `focus` as the reply to request `id`, with its sharpness on `display` when there is one. */
export async function found(id: number, focus: PictureFocus, display?: Blob): Promise<FocusReply> {
  if (display === undefined) return { id, kind: FOCUS_REPLY.found, focus };
  try {
    return {
      id,
      kind: FOCUS_REPLY.found,
      focus: { ...focus, sharpness: await screenSharpness(display, focus) },
    };
  } catch (error) {
    return { id, kind: FOCUS_REPLY.failed, message: messageOf(error) };
  }
}

interface LoadedModels extends FocusModels {
  readonly runner: FocusRunnerKind;
}

export async function loadFocusModels(
  urls: { readonly cascade: string; readonly objects: string },
  loadObjectRunner: LoadObjectRunner,
): Promise<LoadedModels> {
  const [cascade, objects] = await Promise.all([
    download(urls.cascade, FACE_CASCADE),
    download(urls.objects, OBJECT_NETWORK),
  ]);
  const runner = await loadObjectRunner(parseOnnx(new Uint8Array(objects)));
  return {
    cascade: unpackCascade(new Int8Array(cascade)),
    objects: runner.network,
    runner: runner.kind,
  };
}

export async function download(url: string, what: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The ${what} ${url} did not load: HTTP ${response.status}`);
  return response.arrayBuffer();
}

async function pixelsOf(thumbnail: Blob): Promise<RgbaImage> {
  const bitmap = await createImageBitmap(thumbnail);
  try {
    const { width, height } = bitmap;
    const context = new OffscreenCanvas(width, height).getContext("2d");
    if (!context) throw new Error("The focus worker has no 2D canvas to decode thumbnails in");
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, width, height);
  } finally {
    bitmap.close();
  }
}
