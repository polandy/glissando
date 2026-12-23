import { SHARPNESS_FALL_EXPONENT, SOFT_ON_SCREEN_SHARPNESS } from "../focus/screen-sharpness";
import type { PictureFocus } from "../library/picture-focus";
import type { SlideshowMotion } from "../library/slideshow-motion";
import type { Size } from "../player/ken-burns";
import { MIN_KEN_BURNS_ZOOM, type Easing, type KenBurns } from "../player/slideshow";

/** Every motion, automatic or the user's own, runs at an even pace. */
export const KEN_BURNS_EASING: Easing = "linear";

const MAX_ZOOM = 1.2;

/** Never still: a subject as large as the picture still gets a slight push, cutting its edge. */
export const SMALLEST_ZOOM_TRAVEL = 1.05;

/** Centre of an unbiased picture; also the resting point a pan swings around. */
const BASE_CENTER = 0.5;

/** How far a pan swings the centre from `BASE_CENTER`, kept small for a "gentle" motion. */
const PAN_OFFSET = 0.1;

/** Faces usually sit in the upper part of a portrait photo. */
const PORTRAIT_CENTER_Y = 0.4;

/** Scenery's wide end: the gentlest zoom of its slow zoom-in-or-out while it pans (ADR-0037). */
export const SCENERY_ZOOM_WIDE = 1.15;

/** Scenery's tight end: the closest zoom of the same sweep. */
export const SCENERY_ZOOM_TIGHT = 1.35;

/** The group's box grown by this factor is the room its frame keeps around the people. */
const GROUP_MARGIN = 1.15;

/** The unscaled motion, played while neither a mood nor the slideshow names another. */
export const DEFAULT_KEN_BURNS_STRENGTH = 1;

/** The strength of each motion a mood or the slideshow names; 0 holds every picture still. */
export const KEN_BURNS_STRENGTHS: Readonly<Record<SlideshowMotion, number>> = {
  gentle: 0.5,
  strong: 1.4,
  none: 0,
};

/** Zoom and pan alternate; `strength` scales travel; focus or sharpness lowers zoom (ADR-0061). */
export function autoKenBurns(
  index: number,
  picture: Size,
  focus: PictureFocus | undefined = undefined,
  /** False for a composed pair's half, so the two halves never drift apart (ADR-0028). */
  pansHorizontally = true,
  strength = DEFAULT_KEN_BURNS_STRENGTH,
): KenBurns {
  const zoomsIn = index % 2 === 0;
  const pansRight = index % 2 === 0;
  const sharpZoom =
    focus?.sharpness === undefined ? Infinity : maxZoomForSharpness(focus.sharpness);
  if (focus?.kind === "scenery" && pansHorizontally) {
    return sceneryKenBurns(pansRight, strength, sharpZoom);
  }
  const center = restingCenter(picture, focus);
  const maxZoom = Math.min(largestZoomShowing(focus, strength), sharpZoom);

  const halfPan = pansHorizontally ? (pansRight ? 1 : -1) * ((PAN_OFFSET * strength) / 2) : 0;
  const startCenterX = clampToPicture(center.x - halfPan);
  const endCenterX = clampToPicture(center.x + halfPan);

  return {
    from: {
      zoom: zoomsIn ? MIN_KEN_BURNS_ZOOM : maxZoom,
      centerX: startCenterX,
      centerY: center.y,
    },
    to: {
      zoom: zoomsIn ? maxZoom : MIN_KEN_BURNS_ZOOM,
      centerX: endCenterX,
      centerY: center.y,
    },
    easing: KEN_BURNS_EASING,
  };
}

/** Each pan end sits at its zoom's edge (`sceneryEdge`), so every point stays inside (ADR-0037). */
function sceneryKenBurns(pansRight: boolean, strength: number, sharpZoom: number): KenBurns {
  const wide = Math.min(scaledZoom(SCENERY_ZOOM_WIDE, strength), sharpZoom);
  const tight = Math.min(scaledZoom(SCENERY_ZOOM_TIGHT, strength), sharpZoom);
  const [fromZoom, toZoom] = pansRight ? [wide, tight] : [tight, wide];
  const fromEdge = sceneryEdge(fromZoom);
  const toEdge = sceneryEdge(toZoom);
  const [startX, endX] = pansRight ? [fromEdge, 1 - toEdge] : [1 - fromEdge, toEdge];
  return {
    from: { zoom: fromZoom, centerX: startX, centerY: BASE_CENTER },
    to: { zoom: toZoom, centerX: endX, centerY: BASE_CENTER },
    easing: KEN_BURNS_EASING,
  };
}

/** How far the frame's near edge sits from the picture's own edge at `zoom`. */
function sceneryEdge(zoom: number): number {
  return BASE_CENTER / zoom;
}

function largestZoomShowing(focus: PictureFocus | undefined, strength: number): number {
  const maxZoom = scaledZoom(MAX_ZOOM, strength);
  if (focus?.kind !== "subject") return maxZoom;
  const extent = Math.max(focus.box.width, focus.box.height) * GROUP_MARGIN;
  return Math.min(maxZoom, Math.max(SMALLEST_ZOOM_TRAVEL, 1 / extent));
}

/** `zoom` scaled toward 1 by the Ken Burns strength `s`: `1 + (zoom - 1) * s` (`MOOD.md`). */
function scaledZoom(zoom: number, strength: number): number {
  return 1 + (zoom - 1) * strength;
}

function restingCenter(
  picture: Size,
  focus: PictureFocus | undefined,
): { readonly x: number; readonly y: number } {
  if (focus?.kind === "subject") {
    const { box } = focus;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }
  return {
    x: BASE_CENTER,
    y: picture.height > picture.width ? PORTRAIT_CENTER_Y : BASE_CENTER,
  };
}

function clampToPicture(coordinate: number): number {
  return Math.min(1, Math.max(0, coordinate));
}

/** Stays above `SOFT_ON_SCREEN_SHARPNESS`; never below `SMALLEST_ZOOM_TRAVEL`. */
export function maxZoomForSharpness(score: number): number {
  if (!Number.isFinite(score)) {
    throw new RangeError(`sharpness must be a finite number, got ${score}`);
  }
  const zoomToFloor =
    (Math.max(0, score) / SOFT_ON_SCREEN_SHARPNESS) ** (1 / SHARPNESS_FALL_EXPONENT);
  return Math.max(SMALLEST_ZOOM_TRAVEL, zoomToFloor);
}
