import type { NewSlideshowState } from "../start/new-slideshow-state";
import type { SlideshowChapter } from "../../compose/chapters-of-slideshow";
import type { SlideshowTransition, TransitionChoice } from "../../library/own-timing";
import type { PictureColours } from "../../library/picture-colours";
import type { ResolvedPortraitPictures } from "../../library/portrait-pictures";
import type { SlideshowMotion } from "../../library/slideshow-motion";
import type { SlideshowMood } from "../../library/slideshow-mood";
import type { StoredCard } from "../../library/stored-slideshow";
import type { SlideshowLook } from "../../player/looks/slideshow-look";

/** What the screens show; the composition root derives these from the stored slideshows. */

export interface SlideshowSummary {
  readonly id: string;
  readonly title: string;
  /** Object URLs of the first pictures' thumbnails, in play order; one to three. */
  readonly coverUrls: readonly string[];
  readonly pictureCount: number;
  readonly durationSeconds: number;
  readonly durationApproximate?: boolean | undefined;
  readonly hasMusic: boolean;
  /** ISO 8601 date-time; absent for a card this device only remembers (no creation date kept). */
  readonly createdAt?: string;
}

/** What a device slideshow's card menu does, by slideshow id. */
export interface CardActions {
  /** Asks for the new title first. */
  readonly onRename: (slideshowId: string) => void;
  readonly onDuplicate: (slideshowId: string) => void;
  readonly onSaveAsFile: (slideshowId: string) => void;
  readonly onDelete: (slideshowId: string) => void;
}

/** The start screen's card actions: a rename arrives with the title typed in its dialog. */
export type StartCardActions = Omit<CardActions, "onRename"> & {
  readonly onRename: (slideshowId: string, typed: string) => void;
};

/** How the start of a new slideshow stands: its first picture, and why none was made. */
export interface NewSlideshowView extends NewSlideshowState {
  readonly onDismissProblem: () => void;
}

/** The library's section of server slideshows (`docs/dev/server_library/IN_THE_APP.md`). */
export interface ServerShelf {
  /** The device cannot reach the server: the cards show what it remembers, greyed out. */
  readonly offline: boolean;
  readonly slideshows: readonly SlideshowSummary[];
}

/** Where a slideshow lives, as its screen tells it while the server library is on. */
export type SlideshowStorage =
  | { readonly kind: "server"; readonly saving: boolean; readonly missingCount: number }
  | { readonly kind: "device"; readonly fromImmich: number; readonly fromDevice: number };

/** What the screen asks of its route about where the slideshow lives. */
export type StorageAction = "keepCopy" | "saveOnServer" | "removeMissing";

export interface PictureTile {
  readonly id: string;
  readonly thumbnailUrl: string;
  /** Immich no longer has the picture: a dashed tile in place of its thumbnail. */
  readonly missing?: true;
  /** ISO 8601 date-time. */
  readonly capturedAt: string;
  /** The length of a video slide's excerpt; absent for a still picture. */
  readonly clipMs?: number;
  /** Shown with the picture in the player; absent: none. Normalised (`normalizeCaption`). */
  readonly caption?: string;
  /** The picture plays a Ken Burns motion of the user's own. */
  readonly ownMotion: boolean;
  /** The picture's chosen duration; null while automatic. */
  readonly ownDurationMs: number | null;
  /** The chosen transition it plays into the next picture; null while automatic and at the end. */
  readonly ownTransition: TransitionChoice | null;
  /** The pair partner's number (1-based), when the picture shares a slide with it (ADR-0028). */
  readonly pairedWithNumber: number | null;
  /** Marked alone, it pairs with this number (1-based) again once the mark is cleared. */
  readonly rejoinsWithNumber: number | null;
  /** Shown whole over a blurred copy of itself because a wide screen would crop too much of it. */
  readonly blurredFill: boolean;
  /** Marked never to be composed into a pair. */
  readonly alone: boolean;
  /** Derived from its pixels (`TITLE_CARD_COLOURS.md`); used for a title card tinted `picture`. */
  readonly colours: PictureColours;
}

export interface SlideshowDetails {
  readonly title: string;
  readonly coverUrl: string;
  readonly durationSeconds: number;
  readonly durationApproximate?: boolean | undefined;
  /** How many songs the playlist has; 0 without music. */
  readonly songCount: number;
  /** The first song's file name, or null without music. */
  readonly musicTitle: string | null;
  /** The only song is the one Glissando chose, its music untouched (ADR-0067). */
  readonly songChosenForYou?: boolean;
  /** A song is being chosen and is not in yet (ADR-0067). */
  readonly songComing?: boolean;
  /** How long the playlist plays, or null without music. */
  readonly musicSeconds: number | null;
  /** The user reordered the pictures; otherwise they are in capture-date order. */
  readonly ownOrder: boolean;
  /** Rule C, TRIP_CHAPTERS.md: the owner turned the automatic trip chapters off. */
  readonly automaticChaptersOff: boolean;
  /** Every chapter, automatic and added, in play order (TRIP_CHAPTERS.md). */
  readonly chapters: readonly SlideshowChapter[];
  /** How many pictures play a Ken Burns motion of the user's own. */
  readonly ownMotionCount: number;
  /** How many pictures show for a duration of the user's own. */
  readonly ownDurationCount: number;
  /** How many pictures play a chosen transition into the next one. */
  readonly ownTransitionCount: number;
  /** The transition of every picture without its own. */
  readonly transition: SlideshowTransition;
  /** The stored motion; null while automatic. A mood overrides it. */
  readonly motion: SlideshowMotion | null;
  /** The slideshow's mood (ADR-0045); absent is Custom. */
  readonly mood?: SlideshowMood;
  /** The Mood sheet's "Follow the music's energy" switch (ADR-0046). */
  readonly energyPacing: boolean;
  /** The slideshow's colour grade; `"none"` for its absent setting (ADR-0044). */
  readonly look: SlideshowLook;
  /** How portrait pictures lay out; `"automatic"` for the slideshow's absent setting (ADR-0028). */
  readonly portraitPictures: ResolvedPortraitPictures;
  /** How many slides compose two portrait pictures into one pair. */
  readonly pairCount: number;
  /** The earliest and the latest capture date, ISO 8601. */
  readonly capturedFrom: string;
  readonly capturedTo: string;
  /** In play order; never empty. */
  readonly pictures: readonly PictureTile[];
  /** The opening title slide; absent until the editor creates it (TITLE_SLIDES.md). */
  readonly openingCard?: StoredCard;
  /** The closing slide; absent until the editor creates it (TITLE_SLIDES.md). */
  readonly closingCard?: StoredCard;
}
