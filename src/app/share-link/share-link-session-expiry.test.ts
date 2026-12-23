import { describe, expect, it } from "vitest";
import { LINK, URL_OF_LINK, harness } from "./share-link-session-fixtures";

const WEEK_SECONDS = 604_800;
const EXPIRED_LINK = { ...LINK, expiresAt: "2026-10-11T10:30:00.000Z" };

describe("ShareLinkSession, changing the end date (share_link/THE_LINK.md)", () => {
  it("changes the end date and keeps the address", async () => {
    const { session, api } = harness({ shared: EXPIRED_LINK });
    await session.load();
    expect(session.state.link).toMatchObject({ url: URL_OF_LINK, expired: true });

    await session.changeExpiry("week");

    expect(api.expiryChanges).toEqual([WEEK_SECONDS]);
    expect(session.state).toMatchObject({ pending: null, unanswered: null });
    expect(session.state.link).toEqual({
      url: URL_OF_LINK,
      createdAt: LINK.createdAt,
      expiresAt: "2026-10-18T12:00:00.000Z",
      expired: false,
    });
  });

  it("reports that the link could not be changed", async () => {
    const { session, api, errors } = harness({ shared: LINK });
    await session.load();
    api.down = true;

    await session.changeExpiry("week");

    expect(session.state).toMatchObject({
      pending: null,
      unanswered: "changeExpiry",
      link: { url: URL_OF_LINK, expiresAt: null },
    });
    expect(errors).toEqual([]);
    api.down = false;
    await session.retry();
    expect(api.expiryChanges).toEqual([WEEK_SECONDS]);
    expect(session.state).toMatchObject({
      unanswered: null,
      link: { url: URL_OF_LINK, expiresAt: "2026-10-18T12:00:00.000Z" },
    });
  });

  it("does nothing while another request is pending", async () => {
    const { session, api } = harness({ shared: LINK });
    await session.load();

    await Promise.all([session.changeExpiry("week"), session.changeExpiry("day")]);

    expect(api.expiryChanges).toEqual([WEEK_SECONDS]);
  });
});
