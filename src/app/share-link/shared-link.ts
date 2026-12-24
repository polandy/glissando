import type { ShareLink } from "../../server-library/server-library-client";

/** Where a link opens: the recipient's page, under the origin the app is open at. */
const SHARE_PATH = "/s/";

/** The link as the row and the sheet show it. */
export interface SharedLink {
  readonly url: string;
  /** ISO 8601 date-time the link stops working at; null for a link that never does. */
  readonly expiresAt: string | null;
  /** Whether `expiresAt` has passed: the link answers recipients with "expired". */
  readonly expired: boolean;
}

/** `link` as shown at `origin`, with `now` in ms since the epoch. */
export function sharedLink(link: ShareLink, origin: string, now: number): SharedLink {
  return {
    url: `${origin}${SHARE_PATH}${link.token}`,
    expiresAt: link.expiresAt,
    expired: link.expiresAt !== null && Date.parse(link.expiresAt) <= now,
  };
}
