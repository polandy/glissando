import type { BrowserPlayer } from "../player/browser-player";
import { timelineSeconds } from "./seek";

/** Click or drag along the timeline to seek. */
export function wireTimeline(
  track: HTMLElement,
  player: () => BrowserPlayer,
  seek: (s: number) => void,
): void {
  const seekTo = (event: PointerEvent) =>
    seek(timelineSeconds(event.clientX, track.getBoundingClientRect(), player().duration));
  track.addEventListener("pointerdown", (event) => {
    track.setPointerCapture(event.pointerId);
    seekTo(event);
  });
  track.addEventListener("pointermove", (event) => {
    if (track.hasPointerCapture(event.pointerId)) seekTo(event);
  });
}
