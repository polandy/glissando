import { describe, expect, it } from "vitest";
import { libraryHarness } from "./testing/library-harness";
import { createLinkCopy, jpeg, LINK_COPIES } from "./testing/link-copy";
import { shareOf, SLIDESHOWS } from "./testing/shared-library";

const DAY_SECONDS = 24 * 60 * 60;

/** A link copy, shared with `body`, and its link's token. */
async function sharedCopy(library = libraryHarness(), body: object = {}) {
  const id = await createLinkCopy(library, jpeg(1));
  const shared = library.send("POST", shareOf(id), { body });
  expect(shared.status).toBe(201);
  return { library, id, token: String(shared.json["token"]) };
}

const listed = (library: ReturnType<typeof libraryHarness>) =>
  library.send("GET", LINK_COPIES).json["linkCopies"] as { id: string }[];

describe("the list of shared link copies", () => {
  it("finds a link copy whose id nobody remembers, so its link can be turned off", async () => {
    const { library, token } = await sharedCopy();
    expect(library.send("GET", `/api/share/${token}`).status).toBe(200);

    const [found] = listed(library);
    if (found === undefined) throw new Error("the link copy is not listed");
    expect((await library.sendLater("DELETE", shareOf(found.id))).status).toBe(204);

    const gone = library.send("GET", `/api/share/${token}`);
    expect([gone.status, gone.json["error"]]).toEqual([404, "notShared"]);
    expect(listed(library)).toEqual([]);
  });

  it("answers each copy's id, title and its link's creation and end, newest copy first, without the token", async () => {
    const { library, id: endless, token } = await sharedCopy();
    library.advanceClock(1000);
    const { id: ending } = await sharedCopy(library, { expiresInSeconds: DAY_SECONDS });

    const answer = library.send("GET", LINK_COPIES);

    expect(answer.status).toBe(200);
    expect(answer.json).toEqual({
      linkCopies: [
        {
          id: ending,
          title: "Herbst in Wien",
          createdAt: "2026-10-01T00:00:01.000Z",
          expiresAt: "2026-10-02T00:00:01.000Z",
        },
        {
          id: endless,
          title: "Herbst in Wien",
          createdAt: "2026-10-01T00:00:00.000Z",
          expiresAt: null,
        },
      ],
    });
    expect(answer.text).not.toContain(token);
  });

  it("still lists a copy whose link has expired, as a new end brings the link back", async () => {
    const { library, id } = await sharedCopy(libraryHarness(), { expiresInSeconds: 1 });
    library.advanceClock(2000);

    expect(listed(library)).toMatchObject([{ id }]);
  });

  it("leaves out a copy without a link and an ordinary shared slideshow", async () => {
    const { library, id } = await sharedCopy();
    await createLinkCopy(library, jpeg(2));
    library.send("POST", shareOf(library.create()), { body: {} });

    expect(listed(library)).toMatchObject([{ id }]);
    expect(listed(library)).toHaveLength(1);
  });

  it.each(["", "slideshow", "LinkCopy", "linkCopy&kind=linkCopy"])(
    "refuses to list the kind %j with 400 invalidKind",
    (kind) => {
      const refused = libraryHarness().send("GET", `${SLIDESHOWS}?kind=${kind}`);
      expect([refused.status, refused.json["error"]]).toEqual([400, "invalidKind"]);
    },
  );
});
