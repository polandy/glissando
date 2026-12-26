import type { LinkList, ListedLinkCopy } from "../../server-library/http-link-list-client";
import { sharedLink } from "../share-link/shared-link";

export const LINK_END = { none: "none", ahead: "ahead", past: "past" } as const;
export const LINK_OPENED = { on: "on", never: "never", notSince: "notSince" } as const;

/** Until when a link works; dates are ISO 8601. */
export type LinkEnd =
  | { readonly kind: typeof LINK_END.none }
  | { readonly kind: typeof LINK_END.ahead; readonly at: string }
  | { readonly kind: typeof LINK_END.past; readonly at: string; readonly removedAt: string };

/** What is known of its last opening; a link older than the noting is "not since" then. */
export type LinkOpened =
  | { readonly kind: typeof LINK_OPENED.on; readonly day: string }
  | { readonly kind: typeof LINK_OPENED.never }
  | { readonly kind: typeof LINK_OPENED.notSince; readonly since: string };

/** One row of the list of links (share_link/LINK_LIST.md). */
export interface DeviceLink {
  /** The id of the copy the link opens. */
  readonly id: string;
  readonly title: string;
  readonly pictureCount: number;
  readonly pictureBytes: number;
  readonly thumbnailUrl: string | null;
  readonly url: string;
  readonly madeAt: string;
  readonly fromThisDevice: boolean;
  readonly opened: LinkOpened;
  readonly end: LinkEnd;
}

export interface DeviceLinkPorts {
  /** The origin the app is open at. */
  readonly origin: string;
  /** The time now, in ms since the epoch. */
  now(): number;
  /** Whether this browser remembers the copy as one of its own. */
  isFromThisDevice(copyId: string): boolean;
}

/** The server's list as the step shows it, in the same order. */
export function deviceLinks(list: LinkList, ports: DeviceLinkPorts): DeviceLink[] {
  const now = ports.now();
  return list.links.map((copy) => ({
    id: copy.id,
    title: copy.title,
    pictureCount: copy.pictureCount,
    pictureBytes: copy.pictureBytes,
    thumbnailUrl: copy.firstPictureUrl,
    url: sharedLink(copy.share, ports.origin, now).url,
    madeAt: copy.share.createdAt,
    fromThisDevice: ports.isFromThisDevice(copy.id),
    opened: openedOf(copy, list.opensRecordedSince),
    end: endOf(copy, now),
  }));
}

export const isExpired = (link: DeviceLink): boolean => link.end.kind === LINK_END.past;

function openedOf({ lastOpenedAt, share }: ListedLinkCopy, recordedSince: string): LinkOpened {
  if (lastOpenedAt !== null) return { kind: LINK_OPENED.on, day: lastOpenedAt };
  return Date.parse(share.createdAt) < Date.parse(recordedSince)
    ? { kind: LINK_OPENED.notSince, since: recordedSince }
    : { kind: LINK_OPENED.never };
}

function endOf({ share: { expiresAt }, removedAt }: ListedLinkCopy, now: number): LinkEnd {
  if (expiresAt === null || removedAt === null) return { kind: LINK_END.none };
  return Date.parse(expiresAt) <= now
    ? { kind: LINK_END.past, at: expiresAt, removedAt }
    : { kind: LINK_END.ahead, at: expiresAt };
}
