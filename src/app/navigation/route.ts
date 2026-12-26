/** The player and the settings sheet are modal layers, yet each has a history entry for back. */
export type Route =
  | { readonly screen: "start" }
  | { readonly screen: "settings" }
  /** The links step of the settings sheet (`docs/dev/share_link/LINK_LIST.md`). */
  | { readonly screen: "links" }
  | { readonly screen: "slideshow"; readonly slideshowId: string }
  /** For a new slideshow (slideshow id null) or for adding; `opened` is an album or person. */
  | {
      readonly screen: "immich";
      readonly opened: OpenedSource | null;
      readonly slideshowId: string | null;
    }
  | { readonly screen: "add"; readonly slideshowId: string }
  /** With a picture, the player starts at the slide that plays it; without, at the start. */
  | { readonly screen: "player"; readonly slideshowId: string; readonly pictureId?: string }
  | { readonly screen: "music"; readonly slideshowId: string }
  /** The remote of the TV showing the slideshow; its secret is held in memory, never here. */
  | { readonly screen: "tv"; readonly slideshowId: string }
  | { readonly screen: "picture"; readonly slideshowId: string; readonly pictureId: string }
  | { readonly screen: "frameSetup" }
  /** The running picture frame (`docs/dev/app/FRAME.md`); over start, not over its set-up screen. */
  | { readonly screen: "frame"; readonly albumId: string };

/** What the Immich browser has open below its tabs: one album or one person. */
export interface OpenedSource {
  readonly kind: "album" | "person";
  readonly id: string;
}

const OPENED_KINDS: readonly OpenedSource["kind"][] = ["album", "person"];

export const SLIDESHOW_SCREEN = "slideshow" satisfies Route["screen"];
export const TV_SCREEN = "tv";
export const FRAME_SCREEN = "frame" satisfies Route["screen"];
export const IMMICH_SCREEN = "immich" satisfies Route["screen"];
export const LINKS_SCREEN = "links" satisfies Route["screen"];
export const START_ROUTE: Route = { screen: "start" };
export const SETTINGS_ROUTE = { screen: "settings" } as const satisfies Route;
export const LINKS_ROUTE: Route = { screen: LINKS_SCREEN };

/** The Immich browser picking pictures for a new slideshow. */
export const isNewSlideshowImmich = (route: Route): boolean =>
  route.screen === IMMICH_SCREEN && route.slideshowId === null;

/** The route one level up, or null for the start screen. */
export function parentOf(route: Route): Route | null {
  switch (route.screen) {
    case "start":
      return null;
    case SETTINGS_ROUTE.screen:
    case "slideshow":
    case "frameSetup":
    case "frame":
      return START_ROUTE;
    case LINKS_SCREEN:
      return SETTINGS_ROUTE;
    case "immich":
      if (route.opened !== null) {
        return { screen: "immich", opened: null, slideshowId: route.slideshowId };
      }
      return route.slideshowId === null
        ? START_ROUTE
        : { screen: "add", slideshowId: route.slideshowId };
    case "add":
    case "player":
    case "picture":
    case "music":
    case TV_SCREEN:
      return { screen: "slideshow", slideshowId: route.slideshowId };
  }
}

/** The screens whose selection of pictures lives in memory only. */
const SELECTING_SCREENS: ReadonlySet<Route["screen"]> = new Set(["immich", "add"]);

/** The steps of the one settings sheet. */
const SETTINGS_SHEET_SCREENS: ReadonlySet<Route["screen"]> = new Set([
  SETTINGS_ROUTE.screen,
  LINKS_SCREEN,
]);

export function isSettingsSheet(
  route: Route,
): route is Extract<Route, { screen: "settings" | "links" }> {
  return SETTINGS_SHEET_SCREENS.has(route.screen);
}

/** The screens whose selection of pictures lives in memory; moving between them keeps it. */
export function isSelectingScreen(route: Route): boolean {
  return SELECTING_SCREENS.has(route.screen);
}

/** Whether history may restore it: selections are memory-only, music needs a gesture. */
export function isRestorable(route: Route, from: Route | null): boolean {
  switch (route.screen) {
    case "player":
    case LINKS_SCREEN:
    case "frame":
      return false;
    case SETTINGS_ROUTE.screen:
      // Back from its links step leads here; a closed sheet stays closed.
      return from !== null && SETTINGS_SHEET_SCREENS.has(from.screen);
    case "immich":
    case "add":
      return from !== null && SELECTING_SCREENS.has(from.screen);
    case TV_SCREEN:
      // The remote is reached from its slideshow's screen, never restored from history.
      return from !== null;
    default:
      return true;
  }
}

export function sameRoute(a: Route, b: Route): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}

function parseOpened(value: unknown): OpenedSource | null {
  if (!isRecord(value)) return null;
  const kind = OPENED_KINDS.find((known) => known === value["kind"]);
  const id = value["id"];
  return kind !== undefined && isId(id) ? { kind, id } : null;
}

/** Reads a route back from untrusted history state; anything unknown is null. */
export function parseRoute(state: unknown): Route | null {
  if (!isRecord(state)) {
    return null;
  }
  switch (state["screen"]) {
    // A history entry of the removed import route opens the library.
    case "start":
    case "import":
      return START_ROUTE;
    case SETTINGS_ROUTE.screen:
      return SETTINGS_ROUTE;
    case LINKS_SCREEN:
      return LINKS_ROUTE;
    case "frameSetup":
      return { screen: "frameSetup" };
    case "frame": {
      const albumId = state["albumId"];
      return isId(albumId) ? { screen: "frame", albumId } : null;
    }
    case "player": {
      const { slideshowId, pictureId } = state;
      if (!isId(slideshowId)) return null;
      if (pictureId === undefined) return { screen: "player", slideshowId };
      return isId(pictureId) ? { screen: "player", slideshowId, pictureId } : null;
    }
    case "slideshow":
    case "music":
    case TV_SCREEN:
    case "add": {
      const slideshowId = state["slideshowId"];
      return isId(slideshowId) ? { screen: state["screen"], slideshowId } : null;
    }
    case "picture": {
      const { slideshowId, pictureId } = state;
      return isId(slideshowId) && isId(pictureId)
        ? { screen: "picture", slideshowId, pictureId }
        : null;
    }
    case "immich": {
      const { opened, slideshowId } = state;
      if (slideshowId !== null && !isId(slideshowId)) return null;
      if (opened === null) return { screen: "immich", opened: null, slideshowId };
      const source = parseOpened(opened);
      return source === null ? null : { screen: "immich", opened: source, slideshowId };
    }
    default:
      return null;
  }
}

/** The route `levelsUp` parents above `route`; throws when the path is shorter. */
export function ancestorAt(route: Route, levelsUp: number): Route {
  let current: Route = route;
  for (let level = 0; level < levelsUp; level += 1) {
    const parent = parentOf(current);
    if (parent === null) {
      throw new Error(
        `${JSON.stringify(route)} has no ancestor ${levelsUp} levels up: the path ends after ${level}`,
      );
    }
    current = parent;
  }
  return current;
}
