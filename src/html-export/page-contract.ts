/** Shared by the page's markup and its player script, so a renamed id cannot break the page. */

/** `<script type="application/json">` holding the slideshow in `parseSlideshow` format. */
export const SLIDESHOW_BLOCK_ID = "slideshow";
/** `<script type="application/json">` holding the `PageCopy`. */
export const COPY_BLOCK_ID = "copy";
export const JSON_BLOCK_TYPE = "application/json";
export const MEDIA_BLOCK_TYPE = "application/octet-stream";
/** The attribute of a media block naming its MIME type. */
export const MEDIA_TYPE_ATTRIBUTE = "data-type";
/** The `src` of each track playing the `index`th distinct song, and that song's media block id. */
export function songKey(index: number): string {
  return `s${index}`;
}

/** The `video.src` of each slide playing the `index`th distinct clip, and that clip's block id. */
export function videoKey(index: number): string {
  return `v${index}`;
}

/** The `image.src` of the picture at `index` and its media block's id; a pair slide has two. */
export function pictureKey(index: number): string {
  return `p${index}`;
}

/** Lets a test wait for a state by mutation, not time; "start" means a click on Play is heard. */
export const PAGE_STATE_ATTRIBUTE = "data-state";
export type PageState =
  | "loading"
  | "start"
  | "playing"
  | "paused"
  | "ended"
  | "error"
  // Share page only (docs/dev/SHARE_LINK.md): after Play until playing, link off or expired, server silent.
  | "starting"
  | "gone"
  | "expired"
  | "unreachable";

/** The page's words, in the app's language at export time; keys are the wire contract. */
export interface PageCopy {
  /** Above the title on the start card: "Diashow". */
  readonly eyebrow: string;
  /** "50 Bilder · 4:10 · mit Musik". */
  readonly summary: string;
  /** At the bottom of the start card: "Erstellt mit Glissando · läuft offline". */
  readonly madeWith: string;
  /** Below `madeWith` when a song played is a Glissando sample track, else empty. */
  readonly sampleMusicCredit: string;
  readonly play: string;
  readonly pause: string;
  readonly mute: string;
  readonly unmute: string;
  readonly fullScreen: string;
  /** The timeline's accessible name. */
  readonly timeline: string;
  readonly playAgain: string;
  /** "Diese Diashow lässt sich hier nicht abspielen." */
  readonly cannotPlay: string;
}

export const PAGE_COPY_KEYS = [
  "eyebrow",
  "summary",
  "madeWith",
  "sampleMusicCredit",
  "play",
  "pause",
  "mute",
  "unmute",
  "fullScreen",
  "timeline",
  "playAgain",
  "cannotPlay",
] as const satisfies readonly (keyof PageCopy)[];
