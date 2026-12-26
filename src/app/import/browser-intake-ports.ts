import { readPictureExif } from "../../import/picture-exif";
import { immichPictureSource, type ImmichPictureReaders } from "../../import/immich-picture-source";
import { openClipInVideoElement, videoCaptureDate } from "../../import/browser/video-clip";
import { samplePictureColourPixels } from "../../import/sample-picture-colours";
import type { ImmichPhoto } from "../../immich/immich-client";
import { HttpImmichClient } from "../../immich/http-immich-client";
import { pictureColours } from "../../library/picture-colours";
import { createPlaceDataLoader } from "../../places/place-data-loader";
import { fetchPlaceText } from "../../places/fetch-place-text";
import { createPlaceResolver } from "../../places/place-resolver";
import { WorkerPictureChecker, startCheckWorker } from "../../culling/worker-picture-checker";
import type { Scheduler } from "../../ui-kit/scheduler";
import type { Toaster } from "../toast/toaster";
import type { TranslatorState } from "../i18n/translator-state.svelte";
import type { ClaimLocks } from "./claim-locks";
import type { PictureIntakePorts } from "./picture-intake";
import { pickName } from "./picture-queue";

/** The bundled place list (ADR-0043), relative so it resolves under any base path or `file://`. */
const PLACE_DATA_URL = "./places/cities15000.tsv";

export interface BrowserIntakePortsDependencies {
  readonly immichClient: HttpImmichClient;
  readonly immichReaders: ImmichPictureReaders;
  readonly claimLocks: ClaimLocks | null;
  readonly newId: () => string;
  readonly now: () => Date;
  /** The largest video this device takes in (`deviceMediaLimitBytes`). */
  readonly maxVideoBytes: number;
  readonly onError: (error: unknown) => void;
  readonly log: (error: unknown) => void;
  readonly toaster: Toaster;
  readonly scheduler: Scheduler;
  readonly translator: TranslatorState;
}

/** `store` is each session's own, so callers add it. */
export function browserIntakePorts(
  deps: BrowserIntakePortsDependencies,
): Omit<PictureIntakePorts, "store"> {
  const {
    immichClient,
    immichReaders,
    maxVideoBytes,
    newId,
    now,
    onError,
    log,
    toaster,
    translator,
  } = deps;
  // A fresh, independently memoised loader per call, never a module-level singleton.
  const placeData = createPlaceDataLoader(() => fetchPlaceText(fetch, PLACE_DATA_URL));
  const resolvePlace = createPlaceResolver(() => placeData.load(), log);
  return {
    decode: immichReaders.decode,
    exif: readPictureExif,
    resolvePlace,
    videoClips: {
      openClip: (file) => openClipInVideoElement(file, log),
      captureDate: (file) => videoCaptureDate(file, log),
      maxBytes: maxVideoBytes,
    },
    immichSource: (photo: ImmichPhoto) => immichPictureSource(photo, immichReaders),
    pixels: samplePictureColourPixels,
    immichColours: (photo: ImmichPhoto) =>
      immichClient
        .thumbnail(photo.id, "thumbnail")
        .then(samplePictureColourPixels)
        .then(pictureColours),
    claimLocks: deps.claimLocks,
    checker: new WorkerPictureChecker(startCheckWorker, deps.scheduler),
    newId,
    now,
    onError,
    log,
    toaster,
    removedText: (count: number) => translator.current.t("slideshow.removed", { count }),
    undoLabel: () => translator.current.t("slideshow.undo"),
    stoppedPickText: (pick) => {
      const name = pickName(pick, translator.current.t);
      return pick.stored > 0
        ? translator.current.t("import.pickStoppedKept", { name, count: pick.stored })
        : translator.current.t("import.pickStopped", { name });
    },
  };
}
