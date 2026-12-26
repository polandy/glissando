import { describe, expect, it } from "vitest";
import type { ListedLinkCopy } from "../../server-library/http-link-list-client";
import { deviceLinks, isExpired } from "./device-link";
import {
  AUTUMN,
  GARDEN,
  LAKE,
  listedLink,
  NOW,
  RECORDED_SINCE,
} from "./testing/fake-link-list-api";

const shown = (...links: ListedLinkCopy[]) =>
  deviceLinks(
    { opensRecordedSince: RECORDED_SINCE, links },
    {
      origin: "https://photos.example.org",
      now: () => Date.parse(NOW),
      isFromThisDevice: (copyId) => copyId === LAKE.id,
    },
  );

describe("deviceLinks", () => {
  it("keeps the server's order and builds each address under the app's origin", () => {
    expect(shown(LAKE, GARDEN).map(({ id, url }) => [id, url])).toEqual([
      ["lake", "https://photos.example.org/s/token-of-lake"],
      ["garden", "https://photos.example.org/s/token-of-garden"],
    ]);
  });

  it("marks the links this browser remembers as its own", () => {
    expect(shown(LAKE, AUTUMN).map(({ fromThisDevice }) => fromThisDevice)).toEqual([true, false]);
  });

  it("tells a link without an end, one that ends later and one that ended", () => {
    const links = shown(LAKE, AUTUMN, GARDEN);

    expect(links.map(({ end }) => end)).toEqual([
      { kind: "none" },
      { kind: "ahead", at: "2027-01-24T09:30:00.000Z" },
      { kind: "past", at: "2026-12-02T09:30:00.000Z", removedAt: "2027-01-01T09:30:00.000Z" },
    ]);
    expect(links.map(isExpired)).toEqual([false, false, true]);
  });

  it("counts a link as ended from the very moment of its end", () => {
    const [link] = shown(listedLink("now", { expiresAt: NOW, removedAt: NOW }));

    expect(link?.end.kind).toBe("past");
  });

  it("says never opened only for a link made since openings are noted", () => {
    const older = listedLink("older", {
      share: { token: "t", createdAt: "2026-09-30T08:00:00.000Z", expiresAt: null },
    });

    expect(shown(LAKE, AUTUMN, older).map(({ opened }) => opened)).toEqual([
      { kind: "on", day: "2026-12-20T00:00:00.000Z" },
      { kind: "never" },
      { kind: "notSince", since: RECORDED_SINCE },
    ]);
  });
});
