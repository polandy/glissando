import type { CardItemLayouts } from "../card-item-layouts";
import { cardItemTimingAt, drawsBlurredCopy } from "../card-timing";
import type { PixelPicture } from "../browser/pixel-loader";
import type { Size } from "../ken-burns";
import type { SlideLayer } from "../ports";
import type { EmptyCardTexture } from "./empty-card-texture";
import type { CardRenderTarget } from "./card-render-target";
import { CardItemProgram } from "./card-item-program";
import type { CardTextures } from "./card-textures";
import { TEXTURE_UNITS } from "./texture-units";

/** Sampled like the picture, so the card moves with its slide; no card costs no pass. */
export function renderCardLayer(
  gl: WebGL2RenderingContext,
  cardItems: CardItemProgram,
  cards: CardTextures,
  cardItemLayouts: CardItemLayouts,
  target: CardRenderTarget,
  empty: EmptyCardTexture,
  layer: SlideLayer<PixelPicture>,
  viewport: Size,
): WebGLTexture {
  const visual = layer.card;
  if (visual === undefined || visual.textOpacity <= 0) {
    return empty.texture;
  }
  target.renderInto(viewport, () => {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    cardItems.use();
    drawCardItems(cardItems, cards, cardItemLayouts, layer, viewport);
    gl.disable(gl.BLEND);
  });
  return target.texture;
}

function drawCardItems(
  cardItems: CardItemProgram,
  cards: CardTextures,
  cardItemLayouts: CardItemLayouts,
  layer: SlideLayer<PixelPicture>,
  viewport: Size,
): void {
  const visual = layer.card;
  if (visual === undefined) {
    return;
  }
  const card = visual.card;
  const slices = cardItemLayouts.slicesFor(card, viewport);
  const texture = cards.texture(card, viewport);
  const blurred = drawsBlurredCopy(card.entrance, visual.reducedMotion)
    ? cards.blurredTexture(card, viewport)
    : undefined;
  slices.forEach((slice, index) => {
    const item = cardItemTimingAt(
      card,
      index,
      slices.length,
      visual.slideTimeMs,
      visual.reducedMotion,
    );
    const shared = { slice, driftEm: item.driftEm, scale: item.scale };
    const opacity = item.opacity * visual.textOpacity;
    if (opacity > 0) {
      cardItems.draw(texture, TEXTURE_UNITS.cardItem, viewport, { ...shared, opacity });
    }
    if (blurred !== undefined) {
      const blurOpacity = item.blurOpacity * visual.textOpacity;
      if (blurOpacity > 0) {
        cardItems.draw(blurred, TEXTURE_UNITS.cardItem, viewport, {
          ...shared,
          opacity: blurOpacity,
        });
      }
    }
  });
}
