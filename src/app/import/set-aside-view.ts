import type { StoredPicture } from "../../library/stored-slideshow";
import type { Translator } from "../i18n/translator";

const capturedMs = (picture: StoredPicture): number => Date.parse(picture.capturedAt);

/** A group's shown pictures, kept or set aside, from the earliest to the latest. */
export function byCaptureTime(
  kept: StoredPicture | undefined,
  similar: readonly StoredPicture[],
): StoredPicture[] {
  return [...(kept === undefined ? [] : [kept]), ...similar].sort(
    (first, second) => capturedMs(first) - capturedMs(second),
  );
}

/** The picture captured last, or undefined for none. */
export function latestCaptured(pictures: readonly StoredPicture[]): StoredPicture | undefined {
  return pictures.reduce<StoredPicture | undefined>(
    (found, picture) =>
      found === undefined || capturedMs(picture) > capturedMs(found) ? picture : found,
    undefined,
  );
}

const WHEN_MARK = "\u{E000}";

/** A similar group's heading, split around `{when}` so each language keeps its own word order. */
export function similarGroupHeading(
  { t, formatDate, formatMinuteRange }: Translator,
  sharpestKept: boolean,
  first: StoredPicture,
  last: StoredPicture,
): { before: string; when: string; after: string } {
  const message = t(sharpestKept ? "cull.similarGroupSharpestKept" : "cull.similarGroup", {
    when: WHEN_MARK,
  });
  const [before = "", after = ""] = message.split(WHEN_MARK);
  const when = `${formatDate(first.capturedAt)} ${formatMinuteRange(first.capturedAt, last.capturedAt)}`;
  return { before, when, after };
}
