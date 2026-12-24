import { describe, expect, it } from "vitest";
import { LINK, ORIGIN, URL_OF_LINK, harness } from "./share-link-session-fixtures";

describe("ShareLinkSession, reading and creating the link (share_link/IN_THE_APP.md)", () => {
  it("knows nothing of the link until the server answered", () => {
    const { session } = harness();

    expect(session.state.link).toBeUndefined();
  });

  it("reads a shared slideshow's link, made of the app's origin, /s/ and the token", async () => {
    const { session } = harness({ shared: LINK });

    await session.load();

    expect(session.state.link).toEqual({
      url: URL_OF_LINK,
      expiresAt: null,
      expired: false,
    });
  });

  it("reads a slideshow that is not shared as having no link", async () => {
    const { session } = harness();

    await session.load();

    expect(session.state.link).toBeNull();
  });

  it.each([
    { expiresAt: "2026-10-12T00:00:00.001Z", expired: false },
    { expiresAt: "2026-10-12T00:00:00.000Z", expired: true },
    { expiresAt: "2026-10-01T00:00:00.000Z", expired: true },
  ])("reads a link ending $expiresAt as expired: $expired", async ({ expiresAt, expired }) => {
    const { session } = harness({ shared: { ...LINK, expiresAt } });

    await session.load();

    expect(session.state.link).toMatchObject({ expiresAt, expired });
  });

  it("tells its listeners each change", async () => {
    const { session } = harness({ shared: LINK });
    const seen: unknown[] = [];
    session.subscribe((state) => seen.push(state.link));

    await session.load();

    expect(seen).toContainEqual({
      url: URL_OF_LINK,
      expiresAt: null,
      expired: false,
    });
  });

  it("opens the sheet and closes it again", async () => {
    const { session } = harness({ shared: LINK });
    await session.load();

    await session.open();
    expect(session.state.sheet).toBe("share");
    session.close();

    expect(session.state.sheet).toBe("closed");
  });
});

describe("ShareLinkSession, the link made on opening its sheet (share_link/IN_THE_APP.md)", () => {
  it("makes the link once the link was read as absent, and only once", async () => {
    const { session, api } = harness();
    const release = api.hold();
    const loading = session.load();

    const first = session.open();
    session.close();
    const second = session.open();
    release();
    await Promise.all([loading, first, second]);

    expect(api.expiries).toEqual([null]);
    expect(session.state).toMatchObject({ sheet: "share", pending: null });
    expect(session.state.link?.url).toBe(`${ORIGIN}/s/${api.shared?.token ?? ""}`);
  });

  it("does not make a link while the link is still unread", async () => {
    const { session, api } = harness();
    const release = api.hold();

    const opened = session.open();

    expect(session.state).toMatchObject({ pending: "load", link: undefined });
    api.down = true;
    release();
    await opened;
    expect(session.state).toMatchObject({ unanswered: "load", link: undefined });
    expect(api.expiries).toEqual([]);
  });

  it("makes the link after Try again read it as absent", async () => {
    const { session, api } = harness();
    api.down = true;
    await session.open();
    api.down = false;

    await session.retry();

    expect(api.expiries).toEqual([null]);
    expect(session.state.link).not.toBeNull();
  });

  it("does not make a second link when one exists", async () => {
    const { session, api } = harness({ shared: LINK });

    await session.open();

    expect(session.state.link?.url).toBe(URL_OF_LINK);
    expect(api.expiries).toEqual([]);
  });

  it("makes no link once the sheet was left before the link was read", async () => {
    const { session, api } = harness();
    const release = api.hold();
    const opened = session.open();

    session.close();
    release();
    await opened;

    expect(session.state.link).toBeNull();
    expect(api.expiries).toEqual([]);
  });

  it.each(["close", "dispose"] as const)(
    "makes no link when a retried reading lands after %s",
    async (leave) => {
      const { session, api } = harness();
      api.down = true;
      await session.open();
      api.down = false;
      const release = api.hold();
      const retried = session.retry();

      session[leave]();
      release();
      await retried;

      expect(session.state.link).toBeNull();
      expect(api.expiries).toEqual([]);
    },
  );

  it("says that making failed unexpectedly, and makes it when asked again", async () => {
    const { session, api, errors } = harness();
    await session.load();
    api.failWith = new Error("boom");

    await session.open();
    expect(session.state).toMatchObject({ makeFailed: true, pending: null, link: null });
    expect(errors).toEqual([api.failWith]);
    api.failWith = null;
    await session.makeLink();

    expect(session.state.makeFailed).toBe(false);
    expect(session.state.link).not.toBeNull();
  });
});
