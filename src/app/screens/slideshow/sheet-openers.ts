import { SET_ASIDE_SHEET, type OpenSheet } from "./slideshow-sheets.svelte";

type Focusers<Names extends string> = Readonly<Record<Names, () => void>> | undefined;

/** The parts of the slideshow's screen that open its sheets; undefined until mounted. */
export interface SheetOpeners {
  readonly moreMenu: Focusers<"focus">;
  readonly infoPanel: Focusers<
    "focusLook" | "focusMood" | "focusPictureLength" | "focusPortraitPictures" | "focusShare"
  >;
  readonly picturesColumn:
    | (Focusers<"focusOpeningCard" | "focusClosingCard" | "focusSetAside"> & {
        focusChapter(anchorPictureId: string): void;
      })
    | undefined;
}

/** Hands focus back to the button, row or tile a closed sheet was opened from. */
export function focusSheetOpener(
  closed: OpenSheet,
  { moreMenu, infoPanel, picturesColumn }: SheetOpeners,
): void {
  const focusers: Readonly<Record<OpenSheet["kind"], () => void>> = {
    look: () => infoPanel?.focusLook(),
    mood: () => {
      if ("atPictureLength" in closed && closed.atPictureLength) infoPanel?.focusPictureLength();
      else infoPanel?.focusMood();
    },
    portraitPictures: () => infoPanel?.focusPortraitPictures(),
    share: () => infoPanel?.focusShare(),
    openingCard: () => picturesColumn?.focusOpeningCard(),
    closingCard: () => picturesColumn?.focusClosingCard(),
    [SET_ASIDE_SHEET]: () => picturesColumn?.focusSetAside(),
    chapter: () => {
      if ("anchorPictureId" in closed) picturesColumn?.focusChapter(closed.anchorPictureId);
    },
    focus: () => moreMenu?.focus(),
    delete: () => moreMenu?.focus(),
  };
  focusers[closed.kind]();
}
