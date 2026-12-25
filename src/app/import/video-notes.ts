import type { SkippedFile } from "../../import/picture-import";
import type { VideoRefusal } from "../../import/video-refusal";
import { MAX_VIDEO_EXCERPT_MS, MIN_VIDEO_EXCERPT_MS } from "../../library/own-video";
import type { StoredPicture } from "../../library/stored-slideshow";
import type { MessageKey } from "../i18n/messages";
import type { Translator } from "../i18n/translator";
import { longVideoCount, skippedNotices } from "./import-view";
import type { RefusedVideo } from "./refused-video";

/** What an import has to say about the videos chosen for it. */
export interface VideoNotes {
  readonly refused: readonly RefusedVideo[];
  /** How many videos are longer than an excerpt can be. */
  readonly longCount: number;
  /** The largest video this device takes in. */
  readonly maxVideoBytes: number;
}

export const NO_VIDEO_NOTES: VideoNotes = { refused: [], longCount: 0, maxVideoBytes: 0 };

export const videoNotes = (
  skipped: readonly SkippedFile[],
  pictures: readonly StoredPicture[],
  maxVideoBytes: number,
): VideoNotes => ({
  refused: skippedNotices(skipped).videosRefused,
  longCount: longVideoCount(pictures),
  maxVideoBytes,
});

const MS_PER_SECOND = 1000;
const REFUSAL_LEADS = {
  videoUnplayable: "clip.refusedUnplayable",
  videoTooLarge: "clip.refusedTooLarge",
  videoTooShort: "clip.refusedTooShort",
} as const satisfies Record<VideoRefusal, MessageKey>;

export const refusalText = (
  { fileName, reason }: RefusedVideo,
  maxVideoBytes: number,
  { t, formatBytes, formatTenthSeconds }: Translator,
): string =>
  t(REFUSAL_LEADS[reason], {
    fileName,
    max: formatBytes(maxVideoBytes),
    min: formatTenthSeconds(MIN_VIDEO_EXCERPT_MS / MS_PER_SECOND),
  });

export const longClipsText = (count: number, { t, formatDuration }: Translator): string =>
  t("clip.longNotice", { count, max: formatDuration(MAX_VIDEO_EXCERPT_MS / MS_PER_SECOND) });
