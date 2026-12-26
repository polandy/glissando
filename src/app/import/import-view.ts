import type { VideoRefusal } from "../../import/video-refusal";
import type {
  ImportPick,
  PictureImportState,
  SkipReason,
  SkippedFile,
} from "../../import/picture-import";
import { MAX_VIDEO_EXCERPT_MS } from "../../library/own-video";
import type { StoredPicture } from "../../library/stored-slideshow";
import type { Translator } from "../i18n/translator";
import type { CullingState } from "./picture-culling";
import type { RefusedVideo } from "./refused-video";

/** A failed import takes no more files until it is started over. */
export type PicturesPhase = "empty" | "importing" | "done" | "failed";

export function picturesPhase(state: PictureImportState): PicturesPhase {
  if (state.failed) {
    return "failed";
  }
  if (state.busy) {
    return "importing";
  }
  return state.pictures.length > 0 ? "done" : "empty";
}

/** Files accepted but not yet processed: the strip shows a placeholder tile for each. */
export function pendingPictureCount(state: PictureImportState): number {
  return state.busy ? state.total - state.done : 0;
}

/** Waits until every picture is downscaled and checked (SCOPE.md, interaction rules). */
export function canContinue(state: PictureImportState, culling: CullingState): boolean {
  return !state.busy && culling.checking === null && !state.failed && state.pictures.length > 0;
}

/** Why "Next" is disabled; null once `canContinue` allows it. */
export type ContinueBlockedReason =
  { readonly kind: "importing"; readonly remaining: number } | { readonly kind: "checking" };

/** The reason behind `canContinue`'s false, for the footer to show (IMPORT_ARRANGING.md). */
export function continueBlockedReason(
  state: PictureImportState,
  culling: CullingState,
): ContinueBlockedReason | null {
  if (state.busy) {
    return { kind: "importing", remaining: state.total - state.done };
  }
  return culling.checking === null ? null : { kind: "checking" };
}

/** The footer's text for why "Next"/"Add" is disabled, by `continueBlockedReason`'s result. */
export function continueBlockedText(reason: ContinueBlockedReason, t: Translator["t"]): string {
  return reason.kind === "importing"
    ? t("import.blockedImporting", { count: reason.remaining })
    : t("import.blockedChecking");
}

/** A pick with whether it is the one being read now, the earliest still unfinished. */
export interface PickProgress {
  readonly pick: ImportPick;
  readonly inFlight: boolean;
}

/** Each pick for the queue (PICTURE_IMPORT.md): at most one is marked in flight. */
export function pickProgress(picks: readonly ImportPick[]): readonly PickProgress[] {
  const inFlightId = picks.find((pick) => pick.done < pick.total)?.id;
  return picks.map((pick) => ({ pick, inFlight: pick.id === inFlightId }));
}

/** Whether leaving the screen would throw away something the user chose. */
export function hasSelection(state: {
  readonly busy: boolean;
  readonly pictures: readonly unknown[];
}): boolean {
  return state.busy || state.pictures.length > 0;
}

/** The names of the skipped files by what is told about them. */
export interface SkippedNotices {
  /** Not a picture, or one the browser cannot read. */
  readonly unreadable: readonly string[];
  /** Pictures the browser read but cannot decode. */
  readonly undecodable: readonly string[];
  /** Pictures over the import's size limit. */
  readonly tooLarge: readonly string[];
  /** Photos Immich could not deliver. */
  readonly notDownloaded: readonly string[];
  /** Pictures already in the slideshow being added to, which "Add anyway" takes in after all. */
  readonly alreadyIn: readonly string[];
  /** Pictures this import already took in, which "Add anyway" takes in after all. */
  readonly chosenTwice: readonly string[];
  /** Videos refused, each with why: one notice each. */
  readonly videosRefused: readonly RefusedVideo[];
}

const VIDEO_REFUSALS: ReadonlySet<SkipReason> = new Set<VideoRefusal>([
  "videoUnplayable",
  "videoTooLarge",
  "videoTooShort",
]);

const isVideoRefusal = (reason: SkipReason): reason is VideoRefusal => VIDEO_REFUSALS.has(reason);

/** How many chosen videos are longer than an excerpt can be, so the film plays a part of them. */
export function longVideoCount(pictures: readonly Pick<StoredPicture, "video">[]): number {
  return pictures.filter((picture) => (picture.video?.sourceMs ?? 0) > MAX_VIDEO_EXCERPT_MS).length;
}

export function skippedNotices(skipped: readonly SkippedFile[]): SkippedNotices {
  const namesFor = (matches: (reason: SkipReason) => boolean): string[] =>
    skipped.filter((file) => matches(file.reason)).map((file) => file.fileName);
  return {
    unreadable: namesFor((reason) => reason === "unsupported" || reason === "unreadable"),
    undecodable: namesFor((reason) => reason === "undecodable"),
    tooLarge: namesFor((reason) => reason === "tooLarge"),
    notDownloaded: namesFor((reason) => reason === "notDownloaded"),
    alreadyIn: namesFor((reason) => reason === "alreadyIn"),
    chosenTwice: namesFor((reason) => reason === "chosenTwice"),
    videosRefused: skipped.flatMap(({ fileName, reason }) =>
      isVideoRefusal(reason) ? [{ fileName, reason }] : [],
    ),
  };
}

/** First and last capture date of pictures already in capture order. */
export function captureRange(
  pictures: readonly StoredPicture[],
): { readonly from: string; readonly to: string } | null {
  const first = pictures[0];
  const last = pictures.at(-1);
  return first === undefined || last === undefined
    ? null
    : { from: first.capturedAt, to: last.capturedAt };
}
