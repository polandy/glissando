import { MILLISECONDS_PER_SECOND } from "../player/slideshow";

/** Each picture gets the same `intervalMs`, and the round's end still shows the last one. */
export function pictureIndexAt(
  currentTimeSeconds: number,
  intervalMs: number,
  pictureCount: number,
): number {
  const index = Math.floor((currentTimeSeconds * MILLISECONDS_PER_SECOND) / intervalMs);
  return Math.min(Math.max(index, 0), pictureCount - 1);
}

/** Reports each picture playback moves on to; not the first, on screen from the start. */
export function followShownPicture(
  playback: EventTarget & { readonly currentTime: number },
  intervalMs: number,
  pictureCount: number,
  onPictureChange: (index: number) => void,
): void {
  let shownIndex = 0;
  playback.addEventListener("timeupdate", () => {
    const index = pictureIndexAt(playback.currentTime, intervalMs, pictureCount);
    if (index !== shownIndex) {
      shownIndex = index;
      onPictureChange(index);
    }
  });
}
