import type { PictureFocus } from "../library/picture-focus";
import { findFocus } from "./find-focus";
import { greyFromRgba } from "./grey-image";
import { objectFocus, type ObjectNetwork, type RgbaImage } from "./object-focus";
import { sceneryFocus } from "./scenery-focus";
import type { Cascade } from "./pico";

/** What the detectors need loaded: the face cascade (ADR-0012) and the object network (ADR-0036). */
export interface FocusModels {
  readonly cascade: Cascade;
  readonly objects: ObjectNetwork;
}

/** Faces, else the main object, else scenery (ADR-0037), else nothing; objects only if no face. */
export function detectFocus(image: RgbaImage, { cascade, objects }: FocusModels): PictureFocus {
  const faces = findFocus(greyFromRgba(image.data, image.width, image.height), cascade);
  if (faces.kind === "subject") return faces;
  const object = objectFocus(image, objects);
  return object.kind === "subject" ? object : sceneryFocus(image);
}
