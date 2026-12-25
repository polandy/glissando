import { takeOutPictures } from "./slideshow-edits";
import type { StoredPicture, StoredSlideshow } from "./stored-slideshow";

const USER_FIELDS = [
  "kenBurns",
  "caption",
  "durationMs",
  "transition",
  "alone",
  "video",
] as const satisfies readonly (keyof StoredPicture)[];

/** The user changed the picture itself, such as its caption or its motion. */
export function editedSince(original: StoredPicture, current: StoredPicture): boolean {
  return USER_FIELDS.some(
    (field) => JSON.stringify(original[field]) !== JSON.stringify(current[field]),
  );
}

/** The given pictures leave the slideshow, unless none would stay: then all of them stay. */
export function setPicturesAside(
  slideshow: StoredSlideshow,
  pictureIds: readonly string[],
): StoredSlideshow {
  const aside = new Set(pictureIds);
  const leaving = slideshow.pictures.filter(({ id }) => aside.has(id));
  return leaving.length === 0 || leaving.length === slideshow.pictures.length
    ? slideshow
    : takeOutPictures(slideshow, pictureIds);
}

/** `title` takes the place of `automatic`; a title the user gave stays. */
export function replaceAutomaticTitle(
  slideshow: StoredSlideshow,
  automatic: string,
  title: string,
): StoredSlideshow {
  return slideshow.title === automatic ? { ...slideshow, title } : slideshow;
}
