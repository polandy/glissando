import type { TvSlideshowCard } from "./tv-session-state";
import { TvSession } from "./tv-session";
import { FakeTvApi } from "./testing/fake-tv-api";
import { TvRemoteHolder } from "./tv-remote-holder";
import { createTabStorage } from "./testing/memory-tab-storage";

export const SECRET = "r7Rk2vN8xT4mWp1Lc9Hb3A";
export const OTHER_SECRET = "Zq5Ye0uD6sJf2Gn8Vx4PaB";
export const CODE = "KXQM";
export const TV_APP_ORIGIN = "https://photos.example.org";
export const HIKE = { id: "hike", title: "Mountain hike" };
export const SLIDESHOWS: readonly TvSlideshowCard[] = [
  { id: "july", title: "July 2025", pictureCount: 48, durationSeconds: 200 },
  { ...HIKE, pictureCount: 96, durationSeconds: 400 },
];

/** A session over a server where the TV shows `CODE`, opened from `openedFrom`. */
export function harness({ openedFrom = HIKE.id as string | null } = {}) {
  const api = new FakeTvApi(SLIDESHOWS);
  api.codes.set(CODE, SECRET);
  /** The slideshows whose remote screen was opened. */
  const opened: string[] = [];
  const holder = new TvRemoteHolder(createTabStorage(), () => {});
  const errors: unknown[] = [];
  const logged: unknown[] = [];
  const session = new TvSession(openedFrom, {
    api,
    origin: TV_APP_ORIGIN,
    holder,
    openRemote: (slideshowId) => opened.push(slideshowId),
    onError: (error) => errors.push(error),
    log: (error) => logged.push(error),
  });
  return { api, session, holder, opened, errors, logged };
}
