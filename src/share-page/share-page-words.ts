import type { PageCopy } from "../html-export/page-contract";
import { MILLISECONDS_PER_SECOND } from "../player/slideshow";
import { formatPlayTime } from "../export-player/play-time";
import { TV_TEXT_KEYS, type TvPageWords } from "./tv-page-words";

/** The start card's and controls' words for the share page and a `.glissando` file's index.html. */
export interface PlayerPageWords {
  readonly eyebrow: string;
  /** "{pictures} · {duration} · {music}". */
  readonly summary: string;
  /** "{count} picture" / "{count} pictures". */
  readonly pictures: { readonly one: string; readonly other: string };
  readonly withMusic: string;
  readonly withoutMusic: string;
  readonly madeWith: string;
  /** Below `madeWith` when a played song is a Glissando sample track (SAMPLE_MUSIC.md). */
  readonly sampleMusicCredit: string;
  readonly play: string;
  readonly pause: string;
  readonly mute: string;
  readonly unmute: string;
  readonly fullScreen: string;
  readonly timeline: string;
  readonly playAgain: string;
  readonly cannotPlay: string;
  readonly noscript: string;
}

/** `PlayerPageWords`' plain texts; `pictures` is the one plural. */
export const PLAYER_TEXT_KEYS = [
  "eyebrow",
  "summary",
  "withMusic",
  "withoutMusic",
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
  "noscript",
] as const satisfies readonly Exclude<keyof PlayerPageWords, "pictures">[];

/** Built in for both languages, filled in once the slideshow loads (docs/dev/SHARE_LINK.md). */
export interface SharePageWords extends PlayerPageWords, TvPageWords {
  /** The big Play's name for a slideshow with music. */
  readonly playWithSound: string;
  /** The line under that Play. */
  readonly playsWithSound: string;
  /** The start card's phone-remote offer, on a wide screen. */
  readonly remoteOffer: string;
  /** The chip on an upright phone while the slideshow plays or is paused. */
  readonly turnPhone: string;
  /** After Play, until the player plays. */
  readonly loadingFirst: string;
  /** The chip while the player waits for a late picture. */
  readonly loadingLate: string;
  readonly goneTitle: string;
  readonly goneText: string;
  readonly expiredTitle: string;
  readonly expiredText: string;
  readonly unreachableTitle: string;
  readonly unreachableText: string;
  readonly tryAgain: string;
}

/** Every word that is plain text; `pictures` is the one plural. */
export const SHARE_TEXT_KEYS = [
  ...PLAYER_TEXT_KEYS,
  "playWithSound",
  "playsWithSound",
  "remoteOffer",
  "turnPhone",
  "loadingFirst",
  "loadingLate",
  "goneTitle",
  "goneText",
  "expiredTitle",
  "expiredText",
  "unreachableTitle",
  "unreachableText",
  "tryAgain",
  ...TV_TEXT_KEYS,
] as const satisfies readonly Exclude<keyof SharePageWords, "pictures">[];

export const SHARE_PAGE_LANGUAGES = ["de", "en"] as const;
export type SharePageLanguage = (typeof SHARE_PAGE_LANGUAGES)[number];
export type SharePageLanguages = Readonly<Record<SharePageLanguage, SharePageWords>>;

const GERMAN_PREFIX = "de";
/** Regional formats per language, as the app uses them. */
const LOCALES: Readonly<Record<SharePageLanguage, string>> = { de: "de-DE", en: "en-GB" };
const PLACEHOLDER = /\{(\w+)\}/g;

/** German for a browser in German, English for every other. */
export function shareLanguage(browserLanguage: string): SharePageLanguage {
  return browserLanguage.toLowerCase().startsWith(GERMAN_PREFIX) ? "de" : "en";
}

/** What the start card sums up. */
export interface ShareSummary {
  readonly pictureCount: number;
  readonly durationMs: number;
  readonly withMusic: boolean;
  /** Whether a song the slideshow plays is a sample track, which the start card credits. */
  readonly withSampleMusic: boolean;
}

/** The player page's words for a loaded slideshow. */
export function pageCopyFor(
  words: PlayerPageWords,
  language: SharePageLanguage,
  summary: ShareSummary,
): PageCopy {
  const locale = LOCALES[language];
  const count = summary.pictureCount;
  const pictures =
    new Intl.PluralRules(locale).select(count) === "one"
      ? words.pictures.one
      : words.pictures.other;
  return {
    eyebrow: words.eyebrow,
    summary: fill(words.summary, {
      pictures: fill(pictures, { count: new Intl.NumberFormat(locale).format(count) }),
      duration: formatPlayTime(summary.durationMs / MILLISECONDS_PER_SECOND),
      music: summary.withMusic ? words.withMusic : words.withoutMusic,
    }),
    madeWith: words.madeWith,
    sampleMusicCredit: summary.withSampleMusic ? words.sampleMusicCredit : "",
    play: words.play,
    pause: words.pause,
    mute: words.mute,
    unmute: words.unmute,
    fullScreen: words.fullScreen,
    timeline: words.timeline,
    playAgain: words.playAgain,
    cannotPlay: words.cannotPlay,
  };
}

/** `template` with each `{name}` replaced by `values[name]`. */
export function fill(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(PLACEHOLDER, (placeholder, name: string) => {
    const value = values[name];
    if (value === undefined) {
      throw new Error(`the share page's words have an unknown placeholder ${placeholder}`);
    }
    return value;
  });
}
