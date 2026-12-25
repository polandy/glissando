import type { SkippedFile } from "../../import/picture-import";
import { skippedNotices } from "./import-view";

/** The reasons a slideshow's screen reports, with their leads; duplicates and videos are not. */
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

/** The files an import left out, per created slideshow, in memory: its screen names them. */
export class SkippedFilesHandover {
  readonly #held = new Map<string, readonly SkippedGroup[]>();

  keep(slideshowId: string, skipped: readonly SkippedFile[]): void {
    const notices = skippedNotices(skipped);
    const groups = REPORTED.map(({ reason, lead }) => ({
      lead,
      fileNames: notices[reason],
    })).filter(({ fileNames }) => fileNames.length > 0);
    if (groups.length > 0) this.#held.set(slideshowId, groups);
  }

  groupsOf(slideshowId: string): readonly SkippedGroup[] {
    return this.#held.get(slideshowId) ?? [];
  }

  forget(slideshowId: string): void {
    this.#held.delete(slideshowId);
  }
}
