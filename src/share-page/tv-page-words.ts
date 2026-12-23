/** The TV page's words (`tvPage.*`); part of `SharePageWords`, so in every share page. */
export interface TvPageWords {
  /** The wordmark on the TV's cards. */
  readonly appName: string;
  readonly tvPairTitle: string;
  readonly tvScanCaption: string;
  readonly tvCodeCaption: string;
  readonly tvAllowSound: string;
  readonly tvSoundAllowed: string;
  readonly tvConnectedTitle: string;
  readonly tvConnectedText: string;
  /** "That was “{title}”". */
  readonly tvEndedTitle: string;
  readonly tvEndedText: string;
  readonly tvUnreachableTitle: string;
  readonly tvUnreachableText: string;
  readonly tvControlWithPhone: string;
  readonly tvScanToControl: string;
  /** The QR code's accessible name. */
  readonly tvQrCode: string;
  readonly tvNotePlaying: string;
  readonly tvNotePaused: string;
  readonly tvNoteNext: string;
  readonly tvNotePrevious: string;
  /** "Volume {percent}%". */
  readonly tvNoteVolume: string;
}

export const TV_TEXT_KEYS = [
  "appName",
  "tvPairTitle",
  "tvScanCaption",
  "tvCodeCaption",
  "tvAllowSound",
  "tvSoundAllowed",
  "tvConnectedTitle",
  "tvConnectedText",
  "tvEndedTitle",
  "tvEndedText",
  "tvUnreachableTitle",
  "tvUnreachableText",
  "tvControlWithPhone",
  "tvScanToControl",
  "tvQrCode",
  "tvNotePlaying",
  "tvNotePaused",
  "tvNoteNext",
  "tvNotePrevious",
  "tvNoteVolume",
] as const satisfies readonly (keyof TvPageWords)[];
