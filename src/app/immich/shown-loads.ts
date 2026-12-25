import type { OpenedSource } from "../navigation/route";
import type { BrowserTab, ImmichBrowser } from "./immich-browser";

/** What the browser shows: an opened album or person, else a tab. */
export interface ShownView {
  readonly opened: OpenedSource | null;
  readonly tab: BrowserTab;
  readonly monthsHidden: boolean;
}

/** Asks for the lists the shown view needs; each failure goes to `onError`. */
export function loadShown(
  browser: ImmichBrowser,
  { opened, tab, monthsHidden }: ShownView,
  onError: (error: unknown) => void,
): void {
  if (opened?.kind === "album" || (opened === null && tab === "albums")) {
    browser.loadAlbums().catch(onError);
  }
  if (opened?.kind === "person" || (opened === null && tab === "people")) {
    browser.loadPeople().catch(onError);
  }
  if (opened === null && tab === "photos" && !monthsHidden) {
    browser.loadMonths().catch(onError);
  }
  if (opened === null && tab === "folders") browser.loadFolders().catch(onError);
}
