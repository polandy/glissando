import {
  HTTP_METHOD,
  LIBRARY_PATH,
  type LibraryRequests,
  libraryRequests,
  type LibraryRequestsOptions,
  picturePath,
} from "./http-library-requests";
import type { ShareLink } from "./server-library-client";
import {
  dateTime,
  dateTimeOrNull,
  field,
  mismatch,
  readShareLink,
  text,
} from "./server-library-wire-values";

/** A link to a slideshow on some device, with the copy it opens (share_link/LINK_LIST.md). */
export interface ListedLinkCopy {
  /** The copy's id. */
  readonly id: string;
  readonly title: string;
  readonly pictureCount: number;
  /** The stored picture files' size, without songs. */
  readonly pictureBytes: number;
  /** Null for a copy without pictures. */
  readonly firstPictureUrl: string | null;
  readonly share: ShareLink;
  /** The start of the UTC day it was last opened; null when no opening was noted. */
  readonly lastOpenedAt: string | null;
  /** From when on the server deletes the copy; null for a link that never ends. */
  readonly removedAt: string | null;
}

export interface LinkList {
  /** Since when the server notes openings. */
  readonly opensRecordedSince: string;
  /** Newest link first, expired ones too. */
  readonly links: readonly ListedLinkCopy[];
}

const LINK_COPIES_PATH = `${LIBRARY_PATH}/link-copies`;
/** The answer's field names that other modules use as words of their own. */
const COPY_WIRE = { title: "title", share: "share", pictureCount: "pictureCount" } as const;

/** Reads the list of every link to a device slideshow. */
export class HttpLinkListClient {
  readonly #requests: LibraryRequests;
  readonly #appUrl: string | URL;

  constructor(options: LibraryRequestsOptions) {
    this.#requests = libraryRequests(options);
    this.#appUrl = options.appUrl;
  }

  async list(): Promise<LinkList> {
    const answer = await this.#requests.json(HTTP_METHOD.get, LINK_COPIES_PATH);
    const copies = field(answer, "linkCopies", LINK_COPIES_PATH);
    if (!Array.isArray(copies)) throw mismatch(LINK_COPIES_PATH, "linkCopies", "a list", copies);
    return {
      opensRecordedSince: dateTime(answer, "opensRecordedSince", LINK_COPIES_PATH),
      links: copies.map((copy: unknown) => this.#read(copy)),
    };
  }

  #read(copy: unknown): ListedLinkCopy {
    const id = text(copy, "id", LINK_COPIES_PATH);
    const wireShare = field(copy, COPY_WIRE.share, LINK_COPIES_PATH);
    const share = readShareLink(wireShare, LINK_COPIES_PATH);
    const removedAt = dateTimeOrNull(wireShare, "removedAt", LINK_COPIES_PATH);
    if (share.expiresAt !== null && removedAt === null) {
      throw mismatch(LINK_COPIES_PATH, "removedAt", "a date-time for a link with an end", null);
    }
    const firstPicture = field(copy, "firstPicture", LINK_COPIES_PATH);
    return {
      id,
      title: text(copy, COPY_WIRE.title, LINK_COPIES_PATH),
      pictureCount: amount(copy, COPY_WIRE.pictureCount),
      pictureBytes: amount(copy, "pictureBytes"),
      firstPictureUrl:
        firstPicture === null
          ? null
          : new URL(picturePath(id, text(copy, "firstPicture", LINK_COPIES_PATH)), this.#appUrl)
              .href,
      share,
      lastOpenedAt: dateTimeOrNull(wireShare, "lastOpenedAt", LINK_COPIES_PATH),
      removedAt,
    };
  }
}

function amount(copy: unknown, name: string): number {
  const answer = field(copy, name, LINK_COPIES_PATH);
  if (typeof answer !== "number" || !Number.isInteger(answer) || answer < 0) {
    throw mismatch(LINK_COPIES_PATH, name, "a whole number from 0", answer);
  }
  return answer;
}
