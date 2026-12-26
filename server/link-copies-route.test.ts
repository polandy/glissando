import { describe, expect, it } from "vitest";
import { libraryHarness, sampleDocument } from "./testing/library-harness";
import { createLinkCopy, jpeg, LINK_COPIES as NEW_COPY, sha256 } from "./testing/link-copy";
import { shareOf } from "./testing/shared-library";

const LIST = "/api/library/link-copies";
const DAY_MS = 86_400_000;
const DAY_SECONDS = 86_400;
const START = "2026-10-01T00:00:00.000Z";

type Library = ReturnType<typeof libraryHarness>;

/** Shares the slideshow `id` and answers its link's token. */
const share = (library: Library, id: string, expiresInSeconds: number | null = null): string => {
  const shared = library.send("POST", shareOf(id), { body: { expiresInSeconds } });
  expect(shared.status).toBe(201);
  return String(shared.json["token"]);
};

describe("the list of links to device slideshows", () => {
  it("answers each link copy with its link, on or expired, newest link first, never stored", async () => {
    const library = libraryHarness();
    const expiredId = await createLinkCopy(library, jpeg(1));
    const expiredToken = share(library, expiredId, DAY_SECONDS);
    library.advanceClock(2 * DAY_MS);
    const onId = await createLinkCopy(library, jpeg(2), jpeg(1));
    const onToken = share(library, onId);
    library.advanceClock(5000);
    expect(library.send("GET", `/api/share/${onToken}`).status).toBe(200);

    const answer = library.send("GET", LIST);

    expect(answer.status).toBe(200);
    expect(answer.headers["cache-control"]).toBe("no-store");
    expect(answer.json).toEqual({
      opensRecordedSince: START,
      linkCopies: [
        {
          id: onId,
          title: "Herbst in Wien",
          pictureCount: 2,
          pictureBytes: 8,
          firstPicture: sha256(jpeg(2)),
          share: {
            token: onToken,
            createdAt: "2026-10-03T00:00:00.000Z",
            expiresAt: null,
            lastOpenedAt: "2026-10-03T00:00:00.000Z",
            removedAt: null,
          },
        },
        {
          id: expiredId,
          title: "Herbst in Wien",
          pictureCount: 1,
          pictureBytes: 4,
          firstPicture: sha256(jpeg(1)),
          share: {
            token: expiredToken,
            createdAt: START,
            expiresAt: "2026-10-02T00:00:00.000Z",
            lastOpenedAt: null,
            removedAt: "2026-11-01T00:00:00.000Z",
          },
        },
      ],
    });
  });

  it("answers an empty list in the same shape, never stored", () => {
    const answer = libraryHarness().send("GET", LIST);

    expect(answer.status).toBe(200);
    expect(answer.headers["cache-control"]).toBe("no-store");
    expect(answer.json).toEqual({ opensRecordedSince: START, linkCopies: [] });
  });

  it("leaves out a copy without a link and an ordinary slideshow's link", async () => {
    const library = libraryHarness();
    await createLinkCopy(library, jpeg(1));
    share(library, library.create(sampleDocument("On the server")));
    const listed = await createLinkCopy(library, jpeg(2));
    share(library, listed);

    expect(library.send("GET", LIST).json["linkCopies"]).toMatchObject([{ id: listed }]);
  });

  it("answers no first picture for a copy without pictures", () => {
    const library = libraryHarness();
    const { slideshow, ...document } = sampleDocument();
    const body = { ...document, slideshow: { ...slideshow, pictures: [] } };
    const id = String(library.send("POST", NEW_COPY, { body }).json["id"]);
    share(library, id);

    expect(library.send("GET", LIST).json["linkCopies"]).toMatchObject([
      { id, pictureCount: 0, pictureBytes: 0, firstPicture: null },
    ]);
  });

  it("no longer lists a link once it is turned off", async () => {
    const library = libraryHarness();
    const kept = await createLinkCopy(library, jpeg(1));
    share(library, kept);
    const ended = await createLinkCopy(library, jpeg(2));
    share(library, ended);
    expect(library.send("GET", LIST).json["linkCopies"]).toMatchObject([
      { id: ended },
      { id: kept },
    ]);

    expect((await library.sendLater("DELETE", shareOf(ended))).status).toBe(204);

    expect(library.send("GET", LIST).json["linkCopies"]).toMatchObject([{ id: kept }]);
  });

  it("logs the request alone, never a token or the answer", async () => {
    const library = libraryHarness();
    const token = share(library, await createLinkCopy(library, jpeg(1)));
    library.logged.length = 0;

    expect(library.send("GET", LIST).text).toContain(token);

    expect(library.logged).toEqual([`GET ${LIST} 200`]);
  });

  it("answers nowhere else and to no other method", async () => {
    const library = libraryHarness();
    const token = share(library, await createLinkCopy(library, jpeg(1)));
    expect(library.send("GET", LIST).status).toBe(200);

    const others = [
      ["POST", LIST],
      ["DELETE", LIST],
      ["GET", `${LIST}/`],
      ["GET", "/api/share/link-copies"],
      ["GET", `/api/share/${token}/link-copies`],
      ["GET", "/s/link-copies"],
    ] as const;
    expect(others.map(([method, path]) => library.send(method, path).status)).toEqual(
      others.map(() => 404),
    );
  });
});
