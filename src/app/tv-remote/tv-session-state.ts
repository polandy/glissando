/** A server slideshow as a card in the sheet's pick step. */
export interface TvSlideshowCard {
  readonly id: string;
  readonly title: string;
  readonly pictureCount: number;
  readonly durationSeconds: number;
  readonly durationApproximate?: boolean | undefined;
}

/** "pick": connected, choosing the slideshow. */
export type TvSheetStep = "closed" | "code" | "pick";

export const CLAIM_REQUEST = "claim";
/** Why the server refused a code: it matches no TV, or too many wrong ones came before. */
export const NO_MATCH = "noMatch";
export const TOO_MANY = "tooMany";

/** The requests made one at a time; the list is read beside them. */
export type TvRequest = typeof CLAIM_REQUEST | "show";

export interface TvSessionState {
  readonly step: TvSheetStep;
  /** The letters typed so far, normalised. */
  readonly code: string;
  readonly refused: typeof NO_MATCH | typeof TOO_MANY | null;
  /** The code of the TV the sheet is connected to. */
  readonly connectedCode: string | null;
  /** Undefined until the server answered. */
  readonly slideshows: readonly TvSlideshowCard[] | undefined;
  /** The list is on its way. */
  readonly listing: boolean;
  /** The server did not answer the list; "Try again" reads it once more. */
  readonly listUnanswered: boolean;
  readonly selected: string | null;
  /** The slideshow `show` found no longer on the server. */
  readonly gone: string | null;
  /** The request on its way to the server. */
  readonly pending: TvRequest | null;
  /** The request the server did not answer; "Try again" repeats it. */
  readonly unanswered: TvRequest | null;
  /** The TV was closed before it showed anything: the code step says so. */
  readonly tvClosed: boolean;
}

export const CLOSED: TvSessionState = {
  step: "closed",
  code: "",
  refused: null,
  connectedCode: null,
  slideshows: undefined,
  listing: false,
  listUnanswered: false,
  selected: null,
  gone: null,
  pending: null,
  unanswered: null,
  tvClosed: false,
};
