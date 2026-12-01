import { orderWithGroupAt, orderWithGroupShifted } from "./group-order";
import type { StoredPicture, StoredSlideshow } from "./stored-slideshow";

function withOrder(
  slideshow: StoredSlideshow,
  order: readonly string[],
  newOrder: readonly string[],
): StoredSlideshow {
  if (newOrder === order) {
    return slideshow;
  }
  const byId = new Map(slideshow.pictures.map((picture) => [picture.id, picture]));
  const pictures = newOrder.map((id) => byId.get(id) as StoredPicture);
  return { ...slideshow, pictures, ownOrder: true };
}

/** Any move makes the order the user's own. */
export function moveGroup(
  slideshow: StoredSlideshow,
  pictureIds: readonly string[],
  insertion: number,
): StoredSlideshow {
  const order = slideshow.pictures.map((picture) => picture.id);
  return withOrder(slideshow, order, orderWithGroupAt(order, new Set(pictureIds), insertion));
}

/** Gathers a scattered group first; any move makes the order the user's own. */
export function shiftGroup(
  slideshow: StoredSlideshow,
  pictureIds: readonly string[],
  offset: number,
): StoredSlideshow {
  const order = slideshow.pictures.map((picture) => picture.id);
  return withOrder(slideshow, order, orderWithGroupShifted(order, new Set(pictureIds), offset));
}
