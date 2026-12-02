import type { BundledNotice } from "./ports.ts";

/** What a notice's fields may hold: nothing that could end an HTML comment (`-->`, `--!>`). */
const SAFE_NOTICE_VALUE = /^[\w@/.:+-]+$/;

/** Throws on a notice an HTML comment cannot hold; the build checks each package's notice too. */
export function assertCommentSafe(notice: BundledNotice): void {
  for (const value of Object.values(notice)) {
    if (!SAFE_NOTICE_VALUE.test(value) || value.includes("--")) {
      throw new Error(`"${value}" cannot go into the page's HTML comment of bundled packages`);
    }
  }
}
