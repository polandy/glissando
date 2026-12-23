import type { PageState } from "../html-export/page-contract";

export const CLOSE_ACTION = "close";

export type PageAction =
  | "toggle-play"
  | "seek-back"
  | "seek-forward"
  | "toggle-mute"
  | "toggle-fullscreen"
  | typeof CLOSE_ACTION;

type KeyPress = Pick<
  KeyboardEvent,
  "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "repeat"
>;

/** Playing or paused, it toggles playback even from a focused button; only the close button is pressed. */
export const SPACE_KEY = " ";
const CLOSE_KEY = "Escape";

/** As on common video sites: Space or K, the arrows, M and F. */
const ACTIONS_BY_KEY: Readonly<Record<string, PageAction>> = {
  [SPACE_KEY]: "toggle-play",
  k: "toggle-play",
  K: "toggle-play",
  ArrowLeft: "seek-back",
  ArrowRight: "seek-forward",
  m: "toggle-mute",
  M: "toggle-mute",
  f: "toggle-fullscreen",
  F: "toggle-fullscreen",
};

/** The shortcuts of a playing or paused page; a key with a modifier stays the browser's. */
export function pageActionForKey(press: KeyPress): PageAction | null {
  if (press.altKey || press.ctrlKey || press.metaKey) {
    return null;
  }
  return ACTIONS_BY_KEY[press.key] ?? null;
}

/** What decides whether a shortcut acts. */
export interface PageKeyContext {
  readonly state: PageState;
  readonly withMusic: boolean;
  readonly withFullScreen: boolean;
  readonly withClose: boolean;
}

/** While a start, end or error card shows, only Escape on a page with a close control acts. */
export function pageKeyAction(press: KeyPress, page: PageKeyContext): PageAction | null {
  if (press.key === CLOSE_KEY) return page.withClose && isSinglePress(press) ? CLOSE_ACTION : null;
  if (page.state !== "playing" && page.state !== "paused") return null;
  const action = pageActionForKey(press);
  if (action === "toggle-mute" && !page.withMusic) return null;
  if (action === "toggle-fullscreen" && !page.withFullScreen) return null;
  return action;
}

function isSinglePress(press: KeyPress): boolean {
  return !(press.repeat || press.shiftKey || press.altKey || press.ctrlKey || press.metaKey);
}

/** The focused timeline slider's own keys: the page's seek arrows. */
export function timelineKeyAction(press: KeyPress): "seek-back" | "seek-forward" | null {
  const action = pageActionForKey(press);
  return action === "seek-back" || action === "seek-forward" ? action : null;
}
