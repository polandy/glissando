import type { SkippedFile } from "../../import/picture-import";
import { skippedNotices } from "./import-view";
import { NO_VIDEO_NOTES, type VideoNotes } from "./video-notes";

/** The reasons a slideshow's screen reports, with their leads; duplicates are not. */
const REPORTED = [
  { reason: "unreadable", lead: "import.skipped" },
  { reason: "undecodable", lead: "import.undecodable" },
  { reason: "tooLarge", lead: "import.tooLarge" },
  { reason: "notDownloaded", lead: "import.notDownloaded" },
] as const;

/** The files left out for one reason. */
export interface SkippedGroup {
  readonly lead: (typeof REPORTED)[number]["lead"];
  readonly fileNames: readonly string[];
}

/** The files an import left out and its words on videos, per created slideshow, in memory: its screen names them. */
export class SkippedFilesHandover {
  readonly #held = new Map<string, readonly SkippedGroup[]>();
  readonly #videos = new Map<string, VideoNotes>();
  readonly #listeners = new Set<() => void>();

  /** `videos` where no import screen told of them already. */
  keep(slideshowId: string, skipped: readonly SkippedFile[], videos = NO_VIDEO_NOTES): void {
    const notices = skippedNotices(skipped);
    const groups = REPORTED.map(({ reason, lead }) => ({
      lead,
      fileNames: notices[reason],
    })).filter(({ fileNames }) => fileNames.length > 0);
    if (groups.length === 0 && videos.refused.length === 0 && videos.longCount === 0) return;
    this.#held.set(slideshowId, groups);
    this.#videos.set(slideshowId, videos);
    for (const listener of this.#listeners) listener();
  }

  /** Called whenever files are kept; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  groupsOf(slideshowId: string): readonly SkippedGroup[] {
    return this.#held.get(slideshowId) ?? [];
  }

  /** Null where nothing is held. */
  videosOf(slideshowId: string): VideoNotes | null {
    return this.#videos.get(slideshowId) ?? null;
  }

  forget(slideshowId: string): void {
    this.#videos.delete(slideshowId);
    this.#held.delete(slideshowId);
  }
}
