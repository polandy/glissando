import { describe, expect, it } from "vitest";
import type { TvSession } from "./tv-session";
import type { TvSessionState } from "./tv-session-state";
import { CODE, SECRET, SLIDESHOWS, harness } from "./tv-session-fixtures";

async function connected(options: Parameters<typeof harness>[0] = {}) {
  const parts = harness(options);
  parts.session.open(CODE);
  await parts.api.settled();
  return parts;
}

/** Settles once a later change of the session fits. */
function when(session: TvSession, fits: (state: TvSessionState) => boolean): Promise<void> {
  return new Promise((resolve) => {
    session.subscribe((state) => {
      if (fits(state)) resolve();
    });
  });
}

describe("the TV sheet's pick step (tv_remote/IN_THE_APP.md)", () => {
  it("selects the slideshow the sheet was opened from", async () => {
    const { session } = await connected({ openedFrom: "hike" });

    expect(session.state.selected).toBe("hike");
  });

  it("selects the newest slideshow when opened from the start screen", async () => {
    const { session } = await connected({ openedFrom: null });

    expect(session.state.selected).toBe("july");
  });

  it("hands the secret to the holder and opens the remote screen instead of leaving the app", async () => {
    const { session, api, holder, opened } = await connected();
    session.select("july");

    await session.show();

    expect(api.shown).toEqual([{ remoteSecret: SECRET, slideshowId: "july" }]);
    expect(holder.heldFor("july")).toEqual({ secret: SECRET, tvCode: CODE, slideshowId: "july" });
    expect(holder.heldFor("hike")).toBeNull();
    expect(opened).toEqual(["july"]);
  });

  it("opens the remote again, not the sheet, for the slideshow a held TV is showing", async () => {
    const { session, opened } = await connected({ openedFrom: "hike" });
    await session.show();

    session.open();

    expect(opened).toEqual(["hike", "hike"]);
    expect(session.state.step).toBe("closed");
  });

  it("asks for a code from the start screen while a TV is held", () => {
    const { session, holder, opened } = harness({ openedFrom: null });
    holder.hold({ secret: SECRET, tvCode: CODE, slideshowId: "july" });

    session.open();

    expect(session.state.step).toBe("code");
    expect(opened).toEqual([]);
  });

  it("has its sheet closed when the remote screen opens, so Back does not find it open", async () => {
    const { session } = await connected();

    await session.show();

    expect(session.state.step).toBe("closed");
  });

  it("does not disconnect the TV it handed over to the remote screen", async () => {
    const { session, api, opened } = await connected();
    await session.show();

    session.close();
    await api.settled();

    expect(opened).toHaveLength(1);
    expect(api.disconnected).toEqual([]);
  });

  it("goes back to the code step saying the TV was closed when the session ended", async () => {
    const { session, api, opened } = await connected();
    api.ended.add(SECRET);

    await session.show();

    expect(session.state).toMatchObject({ step: "code", code: "", tvClosed: true });
    expect(opened).toEqual([]);
    await session.type("K");
    expect(session.state.tvClosed).toBe(false);
  });

  it("reads the list again when the chosen slideshow is gone", async () => {
    const { session, api, errors } = await connected({ openedFrom: "hike" });
    api.slideshows = api.slideshows.filter(({ id }) => id !== "hike");

    await session.show();
    await api.settled();

    expect(session.state.slideshows?.map(({ id }) => id)).toEqual(["july"]);
    expect(session.state.selected).toBe("july");
    expect(errors).toEqual([]);
  });

  it("offers Try again when the server does not answer show, which shows", async () => {
    const { session, api, opened } = await connected();
    api.down = true;

    await session.show();
    expect(session.state.unanswered).toBe("show");
    api.down = false;
    await session.retry();

    expect(opened).toEqual(["hike"]);
  });

  it("offers Try again when the list does not come, which reads it", async () => {
    const { session, api } = harness();
    api.listDown = true;
    session.open(CODE);
    await api.settled();
    expect(session.state).toMatchObject({
      step: "pick",
      listUnanswered: true,
      slideshows: undefined,
    });
    api.listDown = false;

    await session.retryList();

    expect(session.state.slideshows).toEqual(SLIDESHOWS);
  });

  it("is listing until the list lands", async () => {
    const { session, api } = harness();
    const landList = api.hold("list");

    session.open(CODE);
    await api.settled();

    expect(session.state).toMatchObject({ step: "pick", listing: true });
    landList();
  });

  it("keeps a show pending when the list lands during it", async () => {
    const { session, api, opened } = harness();
    const landList = api.hold("list");
    session.open(CODE);
    await api.settled();
    session.select("hike");
    const answerShow = api.hold("show");
    const showing = session.show();
    const landed = when(session, (state) => state.slideshows !== undefined);

    landList();
    await landed;
    await api.settled();

    expect(session.state.pending).toBe("show");
    answerShow();
    await showing;
    expect(opened).toEqual(["hike"]);
  });

  it("keeps a failed show offered when the list fails after it", async () => {
    const { session, api } = harness();
    api.listDown = true;
    const failList = api.hold("list");
    session.open(CODE);
    await api.settled();
    session.select("hike");
    api.down = true;
    await session.show();
    const failed = when(session, (state) => state.listUnanswered);

    failList();
    await failed;

    expect(session.state).toMatchObject({ unanswered: "show", pending: null });
  });

  it("disconnects when the sheet closes before a slideshow was shown", async () => {
    const { session, api } = await connected();

    session.close();
    await api.settled();

    expect(session.state.step).toBe("closed");
    expect(api.disconnected).toEqual([SECRET]);
  });

  it("disconnects a TV still waiting for its slideshow when the screen closes", async () => {
    const { session, api } = await connected();
    const told: unknown[] = [];
    session.subscribe((state) => told.push(state));

    session.dispose();
    await api.settled();

    expect(api.disconnected).toEqual([SECRET]);
    expect(told).toEqual([]);
  });

  it("logs a disconnect the server did not answer, the sheet closed all the same", async () => {
    const { session, api, logged, errors } = await connected();
    api.down = true;

    session.close();
    await api.settled();

    expect(session.state.step).toBe("closed");
    expect(logged).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  it("does not open the remote screen when a show lands after the sheet closed", async () => {
    const { session, api, opened } = await connected();

    const showing = session.show();
    session.close();
    await showing;
    await api.settled();

    expect(api.shown).toEqual([{ remoteSecret: SECRET, slideshowId: "hike" }]);
    expect(api.disconnected).toEqual([SECRET]);
    expect(opened).toEqual([]);
  });

  it("stays closed when the TV's end is answered after the sheet closed", async () => {
    const { session, api } = await connected();
    api.ended.add(SECRET);

    const showing = session.show();
    session.close();
    await showing;

    expect(api.disconnected).toEqual([SECRET]);
    expect(session.state).toMatchObject({ step: "closed", tvClosed: false });
  });

  it("does not read the list again when a gone slideshow is answered after the sheet closed", async () => {
    const { session, api } = await connected();
    api.slideshows = [];

    const showing = session.show();
    session.close();
    await showing;
    await api.settled();

    expect(api.disconnected).toEqual([SECRET]);
    expect(session.state).toMatchObject({ step: "closed", slideshows: undefined, pending: null });
  });

  it("drops a list that lands after the sheet closed", async () => {
    const { session, api } = harness();
    const landList = api.hold("list");
    const picking = new Promise<void>((resolve) => {
      session.subscribe((state) => {
        if (state.step === "pick") resolve();
      });
    });
    session.open(CODE);
    await picking;

    session.close();
    landList();
    await api.settled();

    expect(api.disconnected).toEqual([SECRET]);
    expect(session.state.slideshows).toBeUndefined();
    expect(session.state.selected).toBeNull();
  });
});

describe("the sheet of a held TV", () => {
  const held = { secret: SECRET, tvCode: CODE, slideshowId: "july" };

  function openHeld() {
    const parts = harness({ openedFrom: "hike" });
    parts.holder.hold(held);
    parts.session.open();
    return parts;
  }

  it("holds what the TV shows when the sheet closed before show was answered", async () => {
    const { session, api, holder, opened } = openHeld();
    await api.settled();

    const showing = session.show();
    session.close();
    await showing;

    expect(holder.held).toEqual({ ...held, slideshowId: "hike" });
    expect(opened).toEqual([]);
  });

  it("keeps the remote when the server does not answer Disconnect", async () => {
    const { session, api, holder, logged } = openHeld();
    await api.settled();
    api.down = true;

    session.disconnect();
    await api.settled();

    expect(session.state.step).toBe("closed");
    expect(logged).toHaveLength(1);
    expect(holder.held).toEqual(held);
  });
});
