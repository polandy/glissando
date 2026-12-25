import type { SlideshowEditor } from "../editing/slideshow-editor";

/** The picture-list edits `SlideshowScreen` triggers on the editor, passed as one prop. */
export interface SlideshowRoutePictureActions {
  readonly onRemove: (pictureId: string) => void;
  readonly onShiftGroup: (pictureIds: readonly string[], offset: number) => void;
  readonly onRemoveGroup: (pictureIds: readonly string[]) => void;
  readonly onShuffle: () => void;
  readonly onSortByDate: () => void;
  readonly onMoveGroup: (pictureIds: readonly string[], insertion: number) => void;
  readonly onRename: (typed: string) => void;
  /** Splits the portrait pair the picture belongs to (ADR-0028). */
  readonly onSplitPair: (pictureId: string) => void;
  /** Pairs an alone picture with its neighbour again. */
  readonly onRejoinPair: (pictureId: string) => void;
}

/** The edits the actions call. */
type PictureEditor = Pick<
  SlideshowEditor,
  | "remove"
  | "shiftGroup"
  | "removeGroup"
  | "shuffle"
  | "sortByDate"
  | "moveGroup"
  | "rename"
  | "splitPair"
  | "rejoinPair"
>;

/** Calls whichever editor `current` returns, so the actions work once the editor loads. */
export function slideshowRoutePictureActions(
  current: () => PictureEditor | null,
  /** The user moved these pictures. */
  onMoved: (pictureIds: readonly string[]) => void,
): SlideshowRoutePictureActions {
  return {
    onRemove: (pictureId) => current()?.remove(pictureId),
    onShiftGroup: (pictureIds, offset) => {
      onMoved(pictureIds);
      current()?.shiftGroup(pictureIds, offset);
    },
    onRemoveGroup: (pictureIds) => current()?.removeGroup(pictureIds),
    onShuffle: () => current()?.shuffle(),
    onSortByDate: () => current()?.sortByDate(),
    onMoveGroup: (pictureIds, insertion) => {
      onMoved(pictureIds);
      current()?.moveGroup(pictureIds, insertion);
    },
    onRename: (typed) => current()?.rename(typed),
    onSplitPair: (pictureId) => current()?.splitPair(pictureId),
    onRejoinPair: (pictureId) => current()?.rejoinPair(pictureId),
  };
}
