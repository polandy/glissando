import type { PictureFocus } from "../library/picture-focus";
import type { StoredPicture } from "../library/stored-slideshow";
import type { KenBurns } from "../player/slideshow";
import { autoKenBurns, KEN_BURNS_EASING } from "./auto-ken-burns";

/** An own motion stays with the picture; the automatic one follows the position (ADR-0045). */
export function pictureKenBurns(
  index: number,
  picture: StoredPicture,
  focus: PictureFocus | undefined,
  strength?: number,
): KenBurns {
  return picture.kenBurns === undefined
    ? autoKenBurns(index, picture, focus, true, strength)
    : { ...picture.kenBurns, easing: KEN_BURNS_EASING };
}

/** No horizontal pan so both halves stay in step; a paired picture has no own motion (ADR-0028). */
export function pairKenBurns(
  index: number,
  first: StoredPicture,
  firstFocus: PictureFocus | undefined,
  second: StoredPicture,
  secondFocus: PictureFocus | undefined,
  strength?: number,
): { readonly first: KenBurns; readonly second: KenBurns } {
  return {
    first: autoKenBurns(index, first, firstFocus, false, strength),
    second: autoKenBurns(index, second, secondFocus, false, strength),
  };
}
