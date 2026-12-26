import type { OpenedSource } from "../navigation/route";
import type { BrowserTab, ImmichBrowser } from "./immich-browser";

/** What the browser shows: an opened album or person, else a tab. */
export interface ShownView {
  readonly opened: OpenedSource | null;
  readonly tab: BrowserTab;
  readonly monthsHidden: boolean;
}

type Load = (browser: ImmichBrowser, monthsHidden: boolean) => Promise<void> | null;

const OPENED_LOADS: Record<OpenedSource["kind"], Load> = {
  album: (browser) => browser.loadAlbums(),
  person: (browser) => browser.loadPeople(),
};

const TAB_LOADS: Record<BrowserTab, Load> = {
  photos: (browser, monthsHidden) => (monthsHidden ? null : browser.loadMonths()),
  albums: (browser) => browser.loadAlbums(),
  people: (browser) => browser.loadPeople(),
  folders: (browser) => browser.loadFolders(),
};

/** Asks for the lists the shown view needs; each failure goes to `onError`. */
export function loadShown(
  browser: ImmichBrowser,
  { opened, tab, monthsHidden }: ShownView,
  onError: (error: unknown) => void,
): void {
  const load = opened === null ? TAB_LOADS[tab] : OPENED_LOADS[opened.kind];
  load(browser, monthsHidden)?.catch(onError);
}
