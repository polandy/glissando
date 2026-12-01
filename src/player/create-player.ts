import { startPictureDecodeWorker } from "./browser/start-picture-decode-worker";
import {
  createBrowserPlayer,
  type BrowserPlayer,
  type BrowserPlayerOptions,
} from "./browser-player";
import type { Slideshow } from "./slideshow";

export type CreatePlayerOptions = Omit<BrowserPlayerOptions, "startDecodeWorker">;

/** WebGL2 with worker decoding where available, otherwise the DOM fallback. */
export function createPlayer(
  container: HTMLElement,
  slideshow: Slideshow,
  options: CreatePlayerOptions = {},
): BrowserPlayer {
  return createBrowserPlayer(container, slideshow, {
    ...options,
    startDecodeWorker: startPictureDecodeWorker,
  });
}
