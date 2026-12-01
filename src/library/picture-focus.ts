/** A box in picture coordinates: 0..1 from the top left, inside the picture. */
export interface FocusBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What found a subject: a face (pico, ADR-0012), an object (YOLOX-nano, ADR-0036) or Immich's faces. */
export const SUBJECT_FINDERS = ["face", "object", "immich-faces"] as const;
export type SubjectFinder = (typeof SUBJECT_FINDERS)[number];

/** People or subject box, scenery (no one thing to aim at), or nothing. */
export type PictureFocus = (
  | { readonly kind: "subject"; readonly box: FocusBox; readonly foundBy: SubjectFinder }
  | { readonly kind: "scenery" }
  | { readonly kind: "none" }
) & {
  /** The subject's, else the whole picture's, sharpness on screen; absent: not measured (ADR-0061). */
  readonly sharpness?: number;
};

/** A version below `FOCUS_DETECTOR_VERSION` is outdated and looked at again (ADR-0041). */
export interface StoredFocus {
  readonly focus: PictureFocus;
  readonly detector: number;
}
