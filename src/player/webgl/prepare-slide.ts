import type { PixelPicture } from "../browser/pixel-loader";
import { drawsBlurredCopy } from "../card-timing";
import type { Size } from "../ken-burns";
import type { PreparedSlide } from "../ports";
import type { Card } from "../slideshow";
import type { CaptionTextures } from "./caption-textures";
import type { CardTextures } from "./card-textures";
import type { PictureTextures } from "./picture-textures";

export interface PrepareTargets {
  readonly pictures: PictureTextures;
  readonly captions: CaptionTextures;
  readonly cards: CardTextures;
  readonly displaySize: () => Size;
}

/** One upload step per call; the caller checks the context is not lost. */
export function prepareSlide(targets: PrepareTargets, slide: PreparedSlide<PixelPicture>): void {
  if ("ground" in slide) {
    prepareCard(targets, slide.card);
    return;
  }
  if (!targets.pictures.isComplete(slide.picture)) {
    targets.pictures.prepareStep(slide.picture);
    return;
  }
  targets.captions.texture(slide.picture, slide.caption, targets.displaySize());
  if (slide.card !== undefined) {
    prepareCard(targets, slide.card);
  }
}

/** Always prepares `focus`'s blurred copy: `PreparedSlide` has no reduced-motion signal. */
function prepareCard(targets: PrepareTargets, card: Card): void {
  const viewport = targets.displaySize();
  targets.cards.texture(card, viewport);
  if (drawsBlurredCopy(card.entrance, false)) {
    targets.cards.blurredTexture(card, viewport);
  }
}
