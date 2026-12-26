import { FakeReachability } from "../server-library/testing/fake-reachability";
import { describe, expect, it } from "vitest";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { ShareLinkSession } from "../share-link/share-link-session";
import type { DeviceCopySession } from "../share-link/device-copy-session";
import type { ShareLinkState } from "../share-link/share-link-state";
import {
  deviceSlideshow,
  fakeDeviceCopySession,
} from "../share-link/testing/fake-device-copy-session";
import { FakeShareLinkApi } from "../share-link/testing/fake-share-link-api";
import type { TvSession } from "../tv-remote/tv-session";
import { harness } from "../tv-remote/tv-session-fixtures";
import { ScreenStorage } from "./screen-storage.svelte";
import { createTranslator } from "../i18n/translator";
import { Toaster } from "../toast/toaster";
import type { SlideshowHome } from "./slideshow-storage";

const REACHABILITY = new FakeReachability();
const toaster = new Toaster(new FakeScheduler());
const translator = createTranslator("de");

function screenStorage(home: SlideshowHome) {
  const sessions: ShareLinkSession[] = [];
  const tvSessions: TvSession[] = [];
  const copySessions: DeviceCopySession[] = [];
  const storage = new ScreenStorage({
    home,
    slideshowId: "show",
    sessions: {
      reachability: REACHABILITY,
      newShareLinkSession: (slideshowId) => {
        const session = new ShareLinkSession(slideshowId, {
          api: new FakeShareLinkApi(slideshowId, null),
          origin: "https://photos.example.org",
          scheduler: new FakeScheduler(),
          now: () => 0,
          clipboard: null,
          shareSheet: null,
          openTab: () => {},
          onTurnedOff: () => {},
          log: () => {},
          onError: (error) => {
            throw error;
          },
        });
        sessions.push(session);
        return session;
      },
      newTvSession: (slideshowId) => {
        const { session } = harness({ openedFrom: slideshowId });
        tvSessions.push(session);
        return session;
      },
      newDeviceCopySession: (slideshowId) => {
        const { session } = fakeDeviceCopySession({
          slideshow: { ...deviceSlideshow(1), id: slideshowId },
        });
        copySessions.push(session);
        return session;
      },
    },
    thumbnails: { missing: new Set(), missingCount: () => 0 },
    editor: () => null,
    notices: { toaster, translator },
  });
  return { storage, sessions, tvSessions, copySessions };
}

describe("the slideshow screen's storage, share link and TV (share_link/, tv_remote/)", () => {
  it("gives a server slideshow its share link and TV sessions", () => {
    const server = screenStorage("server");

    expect(server.storage.serverRows).toEqual({
      shareLink: server.sessions[0],
      deviceCopy: null,
      tv: server.tvSessions[0],
      reachability: REACHABILITY,
      sayNeedsServer: expect.any(Function),
    });
    expect(server.copySessions).toEqual([]);
  });

  it("gives a device slideshow the link row, which needs the server, but no TV", () => {
    const device = screenStorage("device");
    const copy = device.copySessions[0];

    expect(copy).toBeDefined();
    expect(device.storage.serverRows).toEqual({
      shareLink: copy?.link,
      deviceCopy: copy,
      tv: null,
      reachability: REACHABILITY,
      sayNeedsServer: expect.any(Function),
    });
    expect(device.sessions).toEqual([]);
    expect(device.tvSessions).toEqual([]);
  });

  it("says in a toast that the Glissando server is needed", () => {
    screenStorage("server").storage.serverRows.sayNeedsServer();

    expect(toaster.current?.text).toBe("Braucht eine Verbindung zu deinem Glissando-Server.");
  });

  it("ends the share link and TV sessions with the screen", async () => {
    const { storage, sessions, tvSessions } = screenStorage("server");
    const tv = tvSessions[0];
    if (tv === undefined) throw new Error("a server slideshow has a TV session");
    const toldTv: unknown[] = [];
    tv.subscribe((state) => toldTv.push(state));
    const session = sessions[0];
    if (session === undefined) throw new Error("a server slideshow has a share link session");
    const told: ShareLinkState[] = [];
    session.subscribe((state) => told.push(state));

    storage.dispose();
    await session.open();
    tv.open();

    expect(session.state.sheet).toBe("share");
    expect(told).toEqual([]);
    expect(tv.state.step).toBe("code");
    expect(toldTv).toEqual([]);
  });
});
