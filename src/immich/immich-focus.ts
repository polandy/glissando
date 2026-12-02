import { groupFocusBox } from "../library/group-focus-box";
import type { FocusBox, PictureFocus } from "../library/picture-focus";
import type { ImmichFace } from "./immich-client";

const area = (face: ImmichFace): number => (face.x2 - face.x1) * (face.y2 - face.y1);

const clampToPicture = (value: number): number => Math.min(1, Math.max(0, value));

function normalisedBox(face: ImmichFace): FocusBox {
  const left = clampToPicture(face.x1 / face.imageWidth);
  const top = clampToPicture(face.y1 / face.imageHeight);
  const right = clampToPicture(face.x2 / face.imageWidth);
  const bottom = clampToPicture(face.y2 / face.imageHeight);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Largest face box and those not much smaller (ADR-0029); null for none: maybe not scanned yet. */
export function focusFromFaces(faces: readonly ImmichFace[]): PictureFocus | null {
  let largest: ImmichFace | null = null;
  for (const face of faces) {
    if (largest === null || area(face) > area(largest)) {
      largest = face;
    }
  }
  if (largest === null) return null;
  const others = faces.filter((face) => face !== largest).map(normalisedBox);
  return {
    kind: "subject",
    box: groupFocusBox(normalisedBox(largest), others),
    foundBy: "immich-faces",
  };
}
