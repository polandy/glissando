import type { FocusBox, PictureFocus, SubjectFinder } from "../../library/picture-focus";
import type { MessageKey } from "../i18n/messages";
import type {
  FocusDisplayStatus,
  PictureFocusDisplay,
  PictureFocusStatus,
} from "../focus/pictures-focus";

/** Where the marker's chip sits, so it stays on the picture. */
interface ChipPlacement {
  readonly below: boolean;
  readonly alignRight: boolean;
}

/** A marker on the subject box (`foundBy` picks chip and label), a quiet note, or nothing. */
export type FocusIndication =
  | {
      readonly kind: "marker";
      readonly box: FocusBox;
      readonly foundBy: SubjectFinder;
      readonly chip: ChipPlacement;
    }
  | { readonly kind: "no-subject" }
  | { readonly kind: "searching" }
  | { readonly kind: "nothing" };

/** A box starting this close to the picture's top leaves no room for the chip above it. */
const CHIP_ROOM_ABOVE = 0.14;
/** A box ending this far right leaves no room for the chip to run on from its left. */
const CHIP_ROOM_RIGHT = 0.82;

/** A chosen motion aims where its frames say: the focus is not shown then. */
export function focusIndication(focus: PictureFocusStatus, ownMotion: boolean): FocusIndication {
  if (ownMotion) {
    return { kind: "nothing" };
  }
  switch (focus.kind) {
    case "subject":
      return {
        kind: "marker",
        box: focus.box,
        foundBy: focus.foundBy,
        chip: {
          below: focus.box.y < CHIP_ROOM_ABOVE,
          alignRight: focus.box.x + focus.box.width > CHIP_ROOM_RIGHT,
        },
      };
    case "scenery":
    case "none":
      return { kind: "no-subject" };
    case "searching":
      return { kind: "searching" };
    case "not-looked-at":
      return { kind: "nothing" };
  }
}

/** What a found focus is, for the per-kind outdated and chosen-motion sentences of the focus line. */
export type FocusResultKind = "face" | "subject" | "immich" | "scenery" | "none";

export function focusResultKind(found: PictureFocus): FocusResultKind {
  if (found.kind === "subject") {
    switch (found.foundBy) {
      case "face":
        return "face";
      case "object":
        return "subject";
      case "immich-faces":
        return "immich";
    }
  }
  return found.kind === "none" ? "none" : "scenery";
}

/** The status (`pictureFocusDisplay`) and, for a result, what that result is. */
export interface FocusLineView {
  readonly status: FocusDisplayStatus;
  readonly ownMotion: boolean;
  readonly resultKind: FocusResultKind | null;
}

export function focusLineView(
  display: PictureFocusDisplay,
  found: PictureFocus | undefined,
): FocusLineView {
  return {
    status: display.status,
    ownMotion: display.ownMotion,
    resultKind: found === undefined ? null : focusResultKind(found),
  };
}

/** The message, its action (none while still finding) and whether it is the "looking" pill. */
export interface FocusLineText {
  readonly textKey: MessageKey;
  readonly actionKey: MessageKey | null;
  readonly pending: boolean;
}

const RESULT_TEXT: Record<FocusResultKind, MessageKey> = {
  face: "editor.focusFace",
  subject: "editor.focusSubject",
  immich: "editor.focusImmich",
  scenery: "editor.focusScenery",
  none: "editor.focusNone",
};

const OUTDATED_TEXT: Record<FocusResultKind, MessageKey> = {
  face: "editor.focusOutdatedFace",
  subject: "editor.focusOutdatedSubject",
  immich: "editor.focusOutdatedImmich",
  scenery: "editor.focusOutdatedScenery",
  none: "editor.focusOutdatedNone",
};

/** The action a status offers, regardless of chosen motion: a done result offers to look again. */
const ACTION_KEY: Record<FocusDisplayStatus, MessageKey | null> = {
  face: "editor.lookAgain",
  subject: "editor.lookAgain",
  immich: "editor.lookAgain",
  scenery: "editor.lookAgain",
  none: "editor.lookAgain",
  outdated: "editor.lookAgainNow",
  waiting: "editor.lookNow",
  failed: "editor.tryAgain",
  looking: null,
  waitingForServer: null,
};

/** A chosen motion replaces a found result's sentence (ADR-0041); statuses without one stay. */
export function focusLineText({ status, ownMotion, resultKind }: FocusLineView): FocusLineText {
  const actionKey = ACTION_KEY[status];
  if (ownMotion && resultKind !== null) {
    return { textKey: "editor.ownMotion", actionKey, pending: false };
  }
  if (status === "outdated") {
    // "outdated" always comes with `resultKind`; "none" is a type-checking fallback never shown.
    return { textKey: OUTDATED_TEXT[resultKind ?? "none"], actionKey, pending: false };
  }
  if (status === "looking") {
    return { textKey: "editor.searchingFocus", actionKey, pending: true };
  }
  if (status === "waiting") {
    return { textKey: "editor.focusWaiting", actionKey, pending: false };
  }
  if (status === "failed") {
    return { textKey: "editor.focusFailed", actionKey, pending: false };
  }
  if (status === "waitingForServer") {
    return { textKey: "editor.focusWaitingForServer", actionKey, pending: false };
  }
  return { textKey: RESULT_TEXT[status], actionKey, pending: false };
}
