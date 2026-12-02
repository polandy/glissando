import { DEFAULT_SLIDESHOW_LOOK, gradeColour, type SlideshowLook } from "../../../player";

/** A neutral mid-grey: not any one picture's own colour, so every look grades the same input. */
const REFERENCE_GREY: readonly [number, number, number] = [0.5, 0.5, 0.5];

function channel(unit: number): number {
  return Math.round(unit * 255);
}

/** The look's grade on a neutral grey as CSS `rgb()` (ADR-0048); null for "none". */
export function lookSwatchColour(look: SlideshowLook): string | null {
  if (look === DEFAULT_SLIDESHOW_LOOK) {
    return null;
  }
  const [r, g, b] = gradeColour(look, REFERENCE_GREY);
  return `rgb(${channel(r)} ${channel(g)} ${channel(b)})`;
}
