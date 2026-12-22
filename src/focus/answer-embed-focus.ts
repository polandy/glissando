// What the embed's focus worker answers, on a picture as the host hands it over (ADR-0066).
import { drawScaled, fitWithin, THUMBNAIL_BOUND } from "../import/downscale";
import type { PictureFocus } from "../library/picture-focus";
import { found } from "./answer-focus-requests";
import { faceFocus, focusWithoutFace } from "./detect-focus";
import { OBJECT_STEP, type EmbedFocusModels } from "./embed-focus-models";
import {
  FOCUS_REPLY,
  FOCUS_REQUEST,
  WASM_RUNNER,
  type EmbedFocusRequest,
  type FocusReply,
} from "./focus-worker-protocol";
import type { RgbaImage } from "./object-focus";
import type { Cascade } from "./pico";
import { messageOf } from "./post-reply";

export async function answerEmbedFocusRequest(
  request: EmbedFocusRequest,
  models: EmbedFocusModels,
): Promise<FocusReply> {
  const { id } = request;
  if (request.kind === FOCUS_REQUEST.runner) {
    const step = await models.objects();
    return step.kind === OBJECT_STEP.ready
      ? { id, kind: FOCUS_REPLY.runner, runner: WASM_RUNNER }
      : { id, kind: FOCUS_REPLY.unavailable, message: step.reason };
  }
  if (request.kind === FOCUS_REQUEST.measure) return found(id, request.focus, request.display);

  let cascade: Cascade;
  try {
    cascade = await models.cascade();
  } catch (error) {
    return { id, kind: FOCUS_REPLY.unavailable, message: messageOf(error) };
  }
  let detected: Detected;
  try {
    detected = await detect(await detectionPixels(request.picture), cascade, models);
  } catch (error) {
    return { id, kind: FOCUS_REPLY.failed, message: messageOf(error) };
  }
  const { focus, objectsSkipped } = detected;
  const reply = await found(id, focus, request.picture);
  return reply.kind === FOCUS_REPLY.found && objectsSkipped !== undefined
    ? { ...reply, objectsSkipped }
    : reply;
}

interface Detected {
  readonly focus: PictureFocus;
  readonly objectsSkipped?: string;
}

async function detect(
  pixels: RgbaImage,
  cascade: Cascade,
  models: EmbedFocusModels,
): Promise<Detected> {
  const face = faceFocus(pixels, cascade);
  if (face !== null) return { focus: face };
  const step = await models.objects();
  return step.kind === OBJECT_STEP.ready
    ? { focus: focusWithoutFace(pixels, step.network) }
    : { focus: focusWithoutFace(pixels, null), objectsSkipped: step.reason };
}

/** `picture` as the app's detectors see one: downsized to the thumbnail bound. */
export async function detectionPixels(picture: Blob): Promise<RgbaImage> {
  const bitmap = await createImageBitmap(picture);
  try {
    const { width, height } = fitWithin(bitmap, THUMBNAIL_BOUND);
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The focus worker has no 2D canvas to decode pictures in");
    drawScaled(context, bitmap, { width, height });
    return context.getImageData(0, 0, width, height);
  } finally {
    bitmap.close();
  }
}
