import type { StoredSlideshow } from "../../library/stored-slideshow";
import { filePageHtml } from "../file-page-html";

/** The file's `index.html`: own chunk, fetched on first export, precached (ADR-0005). */
export async function bundledFilePage(slideshow: StoredSlideshow): Promise<string> {
  return filePageHtml((await import("virtual:glissando-file-page")).default, slideshow);
}
