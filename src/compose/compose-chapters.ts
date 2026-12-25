import type { PictureFocus } from "../library/picture-focus";
import type { SlideshowTransition } from "../library/own-timing";
import { DEFAULT_CARD_FADE } from "../library/stored-card";
import type { StoredPicture } from "../library/stored-slideshow";
import { inkFor } from "../player/card-palette";
import { CARD_REVEAL_MS } from "../player/card-timing";
import { isGroundSlide, type Card, type PictureSlide, type Slide } from "../player/slideshow";
import {
  pictureOf,
  pictureSlide,
  revealFitsBeforeTransitionOut,
  transitionInto,
  veilColourFor,
  withTransition,
  type PictureSource,
} from "./card-slide";

/** Rule F: the card plays over the anchor's own slide; a dedicated slide only when it cannot. */
export const CHAPTER_SLIDE_MS = 3000;

export interface ComposedChapter {
  readonly anchorPictureId: string;
  readonly title: string;
  readonly subtitle: string;
}

function slideShowsPicture(slide: Slide, imageSrc: string): boolean {
  if (isGroundSlide(slide)) {
    return false;
  }
  return slide.image.src === imageSrc || slide.partner?.image.src === imageSrc;
}

function chapterCard(
  title: string,
  subtitle: string,
  picture: StoredPicture,
  revealAtMs?: number,
): Card {
  const veilColour = veilColourFor("picture", picture);
  return {
    title,
    subtitle,
    style: "quiet",
    position: "bottom-left",
    ink: inkFor(veilColour),
    entrance: "slow-fade",
    veil: { amount: DEFAULT_CARD_FADE / 100, tint: veilColour },
    ...(revealAtMs === undefined ? {} : { revealAtMs }),
  };
}

/** `undefined` when paired, or a video too short for the reveal to end before its transition. */
function mergeChapterOntoAnchor(
  chapter: ComposedChapter,
  picture: StoredPicture,
  slides: readonly Slide[],
  index: number,
): readonly Slide[] | undefined {
  const anchor = slides[index] as PictureSlide;
  if (anchor.partner !== undefined) {
    return undefined;
  }
  const revealAtMs = CHAPTER_SLIDE_MS - CARD_REVEAL_MS;
  const card = chapterCard(chapter.title, chapter.subtitle, picture, revealAtMs);
  if (anchor.video !== undefined) {
    if (!revealFitsBeforeTransitionOut(anchor, revealAtMs)) {
      return undefined;
    }
    const merged: PictureSlide = { ...anchor, card };
    return [...slides.slice(0, index), merged, ...slides.slice(index + 1)];
  }
  const merged: PictureSlide = {
    ...anchor,
    durationMs: anchor.durationMs + CHAPTER_SLIDE_MS,
    card,
  };
  return [...slides.slice(0, index), merged, ...slides.slice(index + 1)];
}

/** Fallback: a dedicated slide of the anchor, card for its whole `CHAPTER_SLIDE_MS`. */
function insertChapterSlide(
  chapter: ComposedChapter,
  picture: StoredPicture,
  slides: readonly Slide[],
  index: number,
  sources: PictureSource,
  focus: ReadonlyMap<string, PictureFocus>,
  defaultTransition: SlideshowTransition,
  kenBurnsStrength: number | undefined,
): readonly Slide[] {
  const chapterSlide = pictureSlide(
    picture,
    0,
    sources,
    focus,
    CHAPTER_SLIDE_MS,
    {
      card: chapterCard(chapter.title, chapter.subtitle, picture),
      ...withTransition(transitionInto(index, defaultTransition, CHAPTER_SLIDE_MS)),
    },
    kenBurnsStrength,
  );
  return [...slides.slice(0, index), chapterSlide, ...slides.slice(index)];
}

function applyChapter(
  chapter: ComposedChapter,
  pictures: readonly StoredPicture[],
  slides: readonly Slide[],
  sources: PictureSource,
  focus: ReadonlyMap<string, PictureFocus>,
  defaultTransition: SlideshowTransition,
  kenBurnsStrength: number | undefined,
): readonly Slide[] {
  const picture = pictureOf(pictures, chapter.anchorPictureId);
  const imageSrc = sources.picture(picture.id);
  const index = slides.findIndex((slide) => slideShowsPicture(slide, imageSrc));
  if (index < 0) {
    throw new RangeError(`no composed slide shows picture "${picture.id}"`);
  }
  return (
    mergeChapterOntoAnchor(chapter, picture, slides, index) ??
    insertChapterSlide(
      chapter,
      picture,
      slides,
      index,
      sources,
      focus,
      defaultTransition,
      kenBurnsStrength,
    )
  );
}

/** Found by image URL, so slide count changes from the cards do not matter. */
export function composeChapters(
  chapters: readonly ComposedChapter[],
  pictures: readonly StoredPicture[],
  slides: readonly Slide[],
  sources: PictureSource,
  focus: ReadonlyMap<string, PictureFocus>,
  defaultTransition: SlideshowTransition,
  kenBurnsStrength?: number,
): readonly Slide[] {
  return chapters.reduce(
    (current, chapter) =>
      applyChapter(chapter, pictures, current, sources, focus, defaultTransition, kenBurnsStrength),
    slides,
  );
}
