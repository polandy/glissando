import { openClipInVideoElement } from "../import/browser/video-clip";
import { startPictureRenditionsWorker } from "../import/browser/start-picture-renditions-worker";
import { WorkerPictureRenditions } from "../import/browser/worker-picture-renditions";
import { decodePicture } from "../import/downscale";
import type { ImmichPictureReaders } from "../import/immich-picture-source";
import type { ImmichAvailability } from "./immich-availability";
import type { ImmichClient, ImmichUnavailableKind } from "./immich-client";

/** For an intake, a server slideshow and a copy; renditions in a worker, so no 4K frame is held. */
export function createImmichReaders(
  client: ImmichClient,
  availability: ImmichAvailability,
  log: (error: unknown) => void,
  maxVideoBytes?: number,
): ImmichPictureReaders {
  const renditions = new WorkerPictureRenditions(startPictureRenditionsWorker, decodePicture);
  return {
    client,
    decode: (file) => renditions.decode(file),
    reportUnavailable: (kind: ImmichUnavailableKind) => availability.report(kind),
    log,
    videos: {
      client,
      openClip: (file) => openClipInVideoElement(file, log),
      ...(maxVideoBytes === undefined ? {} : { maxBytes: maxVideoBytes }),
    },
  };
}
