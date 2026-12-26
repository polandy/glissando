import type { SharedLink } from "./shared-link";

/** The requests the share session sends to the server. */
export const SHARE_LINK_REQUEST = {
  load: "load",
  create: "create",
  changeExpiry: "changeExpiry",
  turnOff: "turnOff",
} as const;

export type ShareLinkRequest = (typeof SHARE_LINK_REQUEST)[keyof typeof SHARE_LINK_REQUEST];

/** What the link sheet shows. */
export const SHARE_SHEET_VIEW = {
  closed: "closed",
  share: "share",
  confirmTurnOff: "confirmTurnOff",
} as const;

export type ShareSheetView = (typeof SHARE_SHEET_VIEW)[keyof typeof SHARE_SHEET_VIEW];

export interface ShareLinkState {
  /** Undefined until the server answered; null while the slideshow is not shared. */
  readonly link: SharedLink | null | undefined;
  readonly sheet: ShareSheetView;
  /** The request on its way to the server. */
  readonly pending: ShareLinkRequest | null;
  /** The request the server did not answer; "Try again" repeats it. */
  readonly unanswered: ShareLinkRequest | null;
  /** Making the link failed for another reason than a silent server. */
  readonly makeFailed: boolean;
  /** "Copy" reads "Copied". */
  readonly copied: boolean;
  readonly qrCodeShown: boolean;
}

export const INITIAL_STATE: ShareLinkState = {
  link: undefined,
  sheet: SHARE_SHEET_VIEW.closed,
  pending: null,
  unanswered: null,
  makeFailed: false,
  copied: false,
  qrCodeShown: false,
};
