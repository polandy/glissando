import { cardWithoutPicture } from "./default-cards";
import { checkStoredCard, type CardInput } from "./stored-card";
import type { StoredPicture, StoredSlideshow } from "./stored-slideshow";

/** Sets the slideshow's title slide; `undefined` removes it. */
export function setOpeningCard(
  slideshow: StoredSlideshow,
  card: CardInput | undefined,
): StoredSlideshow {
  return setCard(slideshow, "openingCard", card);
}

/** Sets the slideshow's closing slide; `undefined` removes it. */
export function setClosingCard(
  slideshow: StoredSlideshow,
  card: CardInput | undefined,
): StoredSlideshow {
  return setCard(slideshow, "closingCard", card);
}

function setCard(
  slideshow: StoredSlideshow,
  key: "openingCard" | "closingCard",
  card: CardInput | undefined,
): StoredSlideshow {
  if (card === undefined) {
    return withoutCard(slideshow, key);
  }
  const pictureIds = new Set(slideshow.pictures.map((picture) => picture.id));
  const checked = checkStoredCard(card, pictureIds, `slideshow "${slideshow.id}".${key}`);
  return key === "openingCard"
    ? { ...slideshow, openingCard: checked }
    : { ...slideshow, closingCard: checked };
}

/** `slideshow` without `key`'s card; each branch deletes a static key (`no-dynamic-delete`). */
function withoutCard(
  slideshow: StoredSlideshow,
  key: "openingCard" | "closingCard",
): StoredSlideshow {
  const next: { -readonly [Key in keyof StoredSlideshow]: StoredSlideshow[Key] } = {
    ...slideshow,
  };
  if (key === "openingCard") {
    delete next.openingCard;
  } else {
    delete next.closingCard;
  }
  return next;
}

/** A card on a removed picture moves to the first or last remaining one, or the swatch. */
export function withPicturesAfterCardRemoval(
  slideshow: StoredSlideshow,
  pictures: readonly StoredPicture[],
  removedPictureIds: ReadonlySet<string>,
): StoredSlideshow {
  const openingCard = cardWithoutPicture(slideshow.openingCard, removedPictureIds, pictures[0]?.id);
  const closingCard = cardWithoutPicture(
    slideshow.closingCard,
    removedPictureIds,
    pictures.at(-1)?.id,
  );
  const next: { -readonly [Key in keyof StoredSlideshow]: StoredSlideshow[Key] } = {
    ...slideshow,
    pictures,
  };
  if (openingCard === undefined) {
    delete next.openingCard;
  } else {
    next.openingCard = openingCard;
  }
  if (closingCard === undefined) {
    delete next.closingCard;
  } else {
    next.closingCard = closingCard;
  }
  return next;
}
