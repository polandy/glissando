/** `PictureImportState` is a type-only import, so there is no runtime cycle. */

import { orderByCaptureDate } from "../compose";
import { pickWithOneDone, picksTruncated } from "./picture-import-picks";
import type { Outcome, Queued } from "./picture-import-outcome";
import type { PictureImportState } from "./picture-import-types";
import type { StoredWithThumbnail } from "./picture-import-types";

export interface ApplyResult {
  readonly change: Partial<PictureImportState>;
  /** The picture to tell `ports.stored` about, if the file was stored. */
  readonly stored?: StoredWithThumbnail;
  /** The duplicate to remember for `addDuplicates`, if the file was skipped as one. */
  readonly duplicate?: {
    readonly source: Queued["source"];
    readonly reason: "alreadyIn" | "chosenTwice";
  };
}

/** `wasStopped`: the file is dropped rather than stored, unless storage ran full. */
export function applyOutcome(
  state: PictureImportState,
  busy: boolean,
  { source, skipDuplicate, pickId }: Queued,
  outcome: Outcome,
  wasStopped: boolean,
): ApplyResult {
  if (outcome.kind === "storageFull") {
    return {
      change: {
        total: state.done,
        picks: picksTruncated(state.picks),
        storageFull: true,
        busy: false,
      },
    };
  }
  if (pickId !== undefined && wasStopped) {
    return { change: { total: state.total - 1, busy } };
  }
  const done = state.done + 1;
  const picks =
    pickId === undefined
      ? state.picks
      : pickWithOneDone(state.picks, pickId, outcome.kind === "stored");
  if (outcome.kind === "stored") {
    return {
      change: {
        done,
        busy,
        picks,
        pictures: orderByCaptureDate([...state.pictures, outcome.picture]),
      },
      stored: {
        picture: outcome.picture,
        thumbnail: outcome.thumbnail,
        takenInAnyway: !skipDuplicate,
      },
    };
  }
  const duplicate =
    outcome.reason === "alreadyIn" || outcome.reason === "chosenTwice"
      ? { source, reason: outcome.reason }
      : undefined;
  return {
    change: {
      done,
      busy,
      picks,
      skipped: [...state.skipped, { fileName: source.fileName, reason: outcome.reason }],
    },
    ...(duplicate === undefined ? {} : { duplicate }),
  };
}
