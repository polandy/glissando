import type { Translator } from "../../i18n/translator";
import type { SlideshowDetails } from "../view-models";

/** Names the pictures that keep a transition of their own; `null` when none does. */
export function ownTransitionNote(
  t: Translator["t"],
  pictures: SlideshowDetails["pictures"],
): string | null {
  const numbers = pictures.flatMap((picture, index) =>
    picture.ownTransition === null ? [] : [index + 1],
  );
  const last = numbers.at(-1);
  if (last === undefined) {
    return null;
  }
  const list =
    numbers.length === 1
      ? String(last)
      : t("transitions.numberList", { rest: numbers.slice(0, -1).join(", "), last });
  return t("transitions.ownKept", { count: numbers.length, numbers: list });
}
