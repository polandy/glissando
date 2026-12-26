import type { Navigator } from "./navigator";
import { sameRoute, SLIDESHOW_SCREEN, TV_SCREEN, type Route } from "./route";

/** Opens the TV's remote with the shown slideshow's screen below it, from wherever the sheet was. */
export function openTvRemote(
  navigator: Pick<Navigator, "route" | "open">,
  slideshowId: string,
): void {
  const slideshow: Route = { screen: SLIDESHOW_SCREEN, slideshowId };
  if (!sameRoute(navigator.route, slideshow)) navigator.open(slideshow);
  navigator.open({ screen: TV_SCREEN, slideshowId });
}
