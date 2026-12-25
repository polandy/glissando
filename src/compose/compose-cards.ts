import type { PictureFocus } from "../library/picture-focus";
import type { SlideshowTransition } from "../library/own-timing";
import type { StoredCard, StoredPicture, StoredSlideshow } from "../library/stored-slideshow";
import { inkFor } from "../player/card-palette";
import { CARD_REVEAL_MS } from "../player/card-timing";
import type { GroundSlide, PictureSlide, Slide } from "../player/slideshow";
import { snapToNextBeat } from "./snap-to-beats";
import { slideOfPicture, type SlideUnit } from "./slide-units";
import {
  CARD_ALONE_MS,
  CARD_HOLD_MS,
  CARD_SLIDE_MS,
  cardFace,
  groundColourOf,
  pictureOf,
  pictureSlide,
  revealFitsBeforeTransitionOut,
  transitionInto,
  veilColourFor,
  withTransition,
  type ComposedCards,
  type PictureSource,
} from "./card-slide";
import { composeClosing } from "./compose-closing-card";

/** Runs after every picture slide is composed; only adds slides or extends the first or last. */

export { CARD_ALONE_MS, CARD_END_FADE_MS, CARD_HOLD_MS, CARD_SLIDE_MS } from "./card-slide";
export type { ComposedCards, PictureSource } from "./card-slide";

export function composeCards(
  stored: Pick<StoredSlideshow, "pictures" | "openingCard" | "closingCard">,
  units: readonly SlideUnit[],
  slides: readonly Slide[],
  sources: PictureSource,
  focus: ReadonlyMap<string, PictureFocus>,
  defaultTransition: SlideshowTransition,
  beatsMs: readonly number[] | undefined,
  kenBurnsStrength?: number,
): ComposedCards {
  const withOpening = composeOpening(
    stored.openingCard,
    stored.pictures,
    units,
    slides,
    sources,
    focus,
    defaultTransition,
    beatsMs,
    kenBurnsStrength,
  );
  const withClosing = composeClosing(
    stored.closingCard,
    stored.pictures,
    units,
    withOpening,
    sources,
    focus,
    defaultTransition,
    kenBurnsStrength,
  );
  return withClosing;
}

function composeOpening(
  card: StoredCard | undefined,
  pictures: readonly StoredPicture[],
  units: readonly SlideUnit[],
  slides: readonly Slide[],
  sources: PictureSource,
  focus: ReadonlyMap<string, PictureFocus>,
  defaultTransition: SlideshowTransition,
  beatsMs: readonly number[] | undefined,
  kenBurnsStrength: number | undefined,
): readonly Slide[] {
  if (card === undefined || card.title === "") {
    return slides;
  }
  if (card.background.kind === "colour") {
    const ground = groundColourOf(card.background.colour);
    const groundSlide: GroundSlide = {
      ground,
      durationMs: CARD_SLIDE_MS,
      card: cardFace(card, inkFor(ground), {}),
      ...withTransition(transitionInto(0, defaultTransition, CARD_SLIDE_MS)),
    };
    return [groundSlide, ...slides];
  }

  const { pictureId, fade, tint } = card.background;
  const picture = pictureOf(pictures, pictureId);
  const unitIndex = slideOfPicture(units, pictures.indexOf(picture));
  const mergeable = unitIndex === 0 && units[0]?.pictureIndices.length === 1;
  const veilColour = veilColourFor(tint, picture);
  const veil = { amount: fade / 100, tint: veilColour };
  const ink = inkFor(veilColour);

  if (!card.motion) {
    const leadSlide = pictureSlide(
      picture,
      0,
      sources,
      focus,
      CARD_SLIDE_MS,
      {
        card: cardFace(card, ink, { veil }),
        ...withTransition(transitionInto(0, defaultTransition, CARD_SLIDE_MS)),
      },
      kenBurnsStrength,
    );
    return [leadSlide, ...slides];
  }

  const revealAtMs = snapToNextBeat(beatsMs, CARD_HOLD_MS);
  const leadMs = revealAtMs + CARD_REVEAL_MS;
  if (mergeable) {
    const first = slides[0] as PictureSlide;
    // A video slide keeps its length: the card merges only if the reveal ends before the handover.
    if (first.video === undefined || revealFitsBeforeTransitionOut(first, revealAtMs)) {
      const merged: PictureSlide = {
        ...first,
        ...(first.video === undefined ? { durationMs: first.durationMs + leadMs } : {}),
        card: cardFace(card, ink, { veil, revealAtMs }),
      };
      return [merged, ...slides.slice(1)];
    }
  }
  const durationMs = leadMs + CARD_ALONE_MS;
  const leadSlide = pictureSlide(
    picture,
    0,
    sources,
    focus,
    durationMs,
    {
      card: cardFace(card, ink, { veil, revealAtMs }),
      ...withTransition(transitionInto(0, defaultTransition, durationMs)),
    },
    kenBurnsStrength,
  );
  return [leadSlide, ...slides];
}
