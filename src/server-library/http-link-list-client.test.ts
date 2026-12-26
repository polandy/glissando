import { describe, expect, it } from "vitest";
import { HttpLinkListClient } from "./http-link-list-client";
import { HttpShareLinkClient } from "./http-share-link-client";
import { publishLinkCopy } from "./link-copy";
import { ServerLibraryUnavailableError } from "./server-library-client";
import { devicePicture, linkCopyHarness } from "./testing/link-copy-harness";
import { serverSlideshow } from "./testing/server-store-harness";

const COPY = {
  id: "a b",
  title: "Summer at the lake",
  pictureCount: 48,
  pictureBytes: 19_500_000,
  firstPicture: "ab".repeat(32),
  share: {
    token: "q7Rk2vN8xT4mWp1Lc9Hb3A",
    createdAt: "2026-12-03T09:30:00.000Z",
    expiresAt: "2027-01-24T09:30:00.000Z",
    lastOpenedAt: "2026-12-20T00:00:00.000Z",
    removedAt: "2027-02-23T09:30:00.000Z",
  },
};
const LIST = { opensRecordedSince: "2026-10-01T08:00:00.000Z", linkCopies: [COPY] };

const answering = (answer: () => Response) =>
  new HttpLinkListClient({
    appUrl: "https://glissando.example/app/",
    fetch: () => Promise.resolve(answer()),
  });
const rejection = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => new Error("expected the reading to fail"),
    (error: unknown) => error,
  );

describe("HttpLinkListClient (share_link/LINK_LIST.md)", () => {
  it("reads the links with the address of each first picture", async () => {
    const { token, createdAt, expiresAt, lastOpenedAt, removedAt } = COPY.share;

    expect(await answering(() => Response.json(LIST)).list()).toEqual({
      opensRecordedSince: LIST.opensRecordedSince,
      links: [
        {
          id: "a b",
          title: "Summer at the lake",
          pictureCount: 48,
          pictureBytes: 19_500_000,
          firstPictureUrl: `https://glissando.example/app/api/library/slideshows/a%20b/pictures/${COPY.firstPicture}`,
          share: { token, createdAt, expiresAt },
          lastOpenedAt,
          removedAt,
        },
      ],
    });
  });

  it("reads what the library service answers for a published copy", async () => {
    const show = serverSlideshow({ id: "show", pictures: [devicePicture("p1")] });
    const { ports, api } = await linkCopyHarness(show);
    const { copyId } = await publishLinkCopy(show, ports, () => undefined);
    const share = await new HttpShareLinkClient(api).share(copyId);

    const { links } = await new HttpLinkListClient(api).list();

    expect(links).toMatchObject([
      { id: copyId, pictureCount: 1, share, lastOpenedAt: null, removedAt: null },
    ]);
    const picture = await api.fetch(links[0]?.firstPictureUrl ?? "");
    expect(picture.status).toBe(200);
  });

  it("reads a copy without pictures", async () => {
    const list = { ...LIST, linkCopies: [{ ...COPY, firstPicture: null, pictureCount: 0 }] };

    const { links } = await answering(() => Response.json(list)).list();

    expect(links[0]?.firstPictureUrl).toBeNull();
  });

  it.each([
    { name: "linkCopies", list: { ...LIST, linkCopies: {} } },
    { name: "opensRecordedSince", list: { ...LIST, opensRecordedSince: "once" } },
    { name: "pictureBytes", list: { ...LIST, linkCopies: [{ ...COPY, pictureBytes: -1 }] } },
    { name: "firstPicture", list: { ...LIST, linkCopies: [{ ...COPY, firstPicture: 7 }] } },
    {
      name: "removedAt",
      list: { ...LIST, linkCopies: [{ ...COPY, share: { ...COPY.share, removedAt: null } }] },
    },
  ])("refuses an answer with a wrong $name, naming it", async ({ name, list }) => {
    const error = await rejection(answering(() => Response.json(list)).list());

    expect(error).toMatchObject({
      message: expect.stringContaining(`/link-copies answered "${name}"`) as unknown,
    });
  });

  it("counts the proxy's sign-in redirect as no answer", async () => {
    const redirect = () => ({ status: 0, ok: false, headers: new Headers() }) as Response;

    expect(await rejection(answering(redirect).list())).toBeInstanceOf(
      ServerLibraryUnavailableError,
    );
  });
});
