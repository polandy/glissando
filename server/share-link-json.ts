import type { ShareLink } from "./library-repository";

/** A time as the API answers it, or null for none. */
export const isoOrNull = (time: number | undefined): string | null =>
  time === undefined ? null : new Date(time).toISOString();

/** The JSON of a slideshow's share link, as the private API answers it. */
export const shareLinkJson = (link: ShareLink | undefined) =>
  link === undefined
    ? null
    : {
        token: link.token,
        createdAt: new Date(link.createdAt).toISOString(),
        expiresAt: isoOrNull(link.expiresAt),
      };
