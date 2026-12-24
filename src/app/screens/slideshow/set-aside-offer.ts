import type { StoredPicture } from "../../../library/stored-slideshow";
import type { SetAsideGroup } from "../../import/picture-culling";

/** The thumbnail URLs of `pictures` by id, without those still loading. */
export function thumbnailUrlsOf(
  pictures: readonly StoredPicture[],
  urls: { get(pictureId: string): string | undefined },
): ReadonlyMap<string, string> {
  return new Map(
    pictures.flatMap(({ id }) => {
      const url = urls.get(id);
      return url === undefined ? [] : [[id, url] as const];
    }),
  );
}

/** The pictures the import set aside and what the user can do with them. */
export interface SetAsideOffer {
  readonly groups: readonly SetAsideGroup[];
  /** 0 when nothing is offered. */
  readonly count: number;
  /** The slideshow's pictures, where a similar group's kept one is unless it was removed. */
  readonly pictures: readonly StoredPicture[];
  /** Thumbnail URLs by picture id. */
  readonly urls: ReadonlyMap<string, string>;
  /** Adds the picture at its place by capture date, as one undoable edit. */
  readonly onTakeIn: (pictureId: string) => void;
  readonly onTakeAllIn: () => void;
  /** Drops the list; the pictures are deleted with the next clean-up. */
  readonly onForget: () => void;
}
