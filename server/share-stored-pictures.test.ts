import { describe, expect, it, vi } from "vitest";
import { libraryHarness } from "./testing/library-harness";
import type { PictureFileStore } from "./picture-files";
import { createLinkCopy, jpeg, sha256 } from "./testing/link-copy";
import { sharedLibrary, shareOf, SECOND_ASSET } from "./testing/shared-library";
import { tvHarness } from "./tv/testing/tv-routes-harness";

const STORED_PICTURE = "x-glissando-stored-picture";
const IMMICH_ASSET = "x-glissando-immich-asset";
const A_DAY_SECONDS = 24 * 60 * 60;
const HASH_1 = sha256(jpeg(1));
const HASH_2 = sha256(jpeg(2));

/** A link copy of two pictures and its link, beside another link copy of a third picture. */
async function sharedLinkCopy(link: { readonly expiresInSeconds?: number } = {}) {
  const library = libraryHarness();
  const otherId = await createLinkCopy(library, jpeg(3));
  const id = await createLinkCopy(library, jpeg(1), jpeg(2));
  const token = String(library.send("POST", shareOf(id), { body: link }).json["token"]);
  const check = (position: string) =>
    library.sendLater("GET", `/internal/share-picture/${token}/${position}`);
  return { library, id, otherId, token, check };
}

describe("the picture check of a shared link copy", () => {
  it("names the stored file of the picture at its number, and no Immich asset", async () => {
    const { id, check } = await sharedLinkCopy();

    const answers = [await check("0"), await check("1")];

    expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
    expect(answers.map((answer) => answer.headers)).toEqual([
      { [STORED_PICTURE]: `${id}/${HASH_1}` },
      { [STORED_PICTURE]: `${id}/${HASH_2}` },
    ]);
  });

  it("answers 404 noSuchPicture for an unknown number", async () => {
    const { check } = await sharedLinkCopy();
    expect((await check("1")).status).toBe(200);
    const answer = await check("2");
    expect([answer.status, answer.json["error"]]).toEqual([404, "noSuchPicture"]);
  });

  it("answers 404 noSuchPicture for a picture whose file is gone", async () => {
    const { library, id, check } = await sharedLinkCopy();
    expect((await check("0")).status).toBe(200);
    await library.pictureFiles.deleteSlideshow(id);
    const answer = await check("0");
    expect([answer.status, answer.json["error"]]).toEqual([404, "noSuchPicture"]);
  });

  it("answers 404 expired for an expired link", async () => {
    const { library, check } = await sharedLinkCopy({ expiresInSeconds: A_DAY_SECONDS });
    expect((await check("0")).status).toBe(200);
    library.advanceClock(A_DAY_SECONDS * 1000);
    const answer = await check("0");
    expect([answer.status, answer.json["error"]]).toEqual([404, "expired"]);
  });

  it("answers 404 notShared for a turned-off link", async () => {
    const { library, id, check } = await sharedLinkCopy();
    expect((await check("0")).status).toBe(200);
    expect((await library.sendLater("DELETE", shareOf(id))).status).toBe(204);
    const answer = await check("0");
    expect([answer.status, answer.json["error"]]).toEqual([404, "notShared"]);
  });

  it.each([
    ["another slideshow's file", (otherId: string) => `../${otherId}/${sha256(jpeg(3))}`],
    ["the same, escaped", (otherId: string) => `..%2F${otherId}%2F${sha256(jpeg(3))}`],
    ["another slideshow's hash", () => sha256(jpeg(3))],
    ["its own hash", () => HASH_1],
    ["a parent folder", () => ".."],
    ["a number and a path", () => `0/${HASH_1}`],
    ["a number with a leading zero", () => "00"],
    ["a negative number", () => "-1"],
  ])("answers 404 and names no file for %s in place of a number", async (_, crafted) => {
    const { check, otherId } = await sharedLinkCopy();
    expect((await check("0")).status).toBe(200);
    const answer = await check(crafted(otherId));
    expect(answer.status).toBe(404);
    expect(answer.headers).not.toHaveProperty(STORED_PICTURE);
  });

  it("still names an ordinary server slideshow's Immich asset, and no stored file", () => {
    const { library, token } = sharedLibrary();
    const answer = library.send("GET", `/internal/share-picture/${token}/1`);
    expect([answer.status, answer.headers]).toEqual([200, { [IMMICH_ASSET]: SECOND_ASSET }]);
  });
});

/** From now on every file of the store reads `by` bytes longer than what was written. */
function resizeFiles(store: PictureFileStore, by: number): void {
  const size = store.size.bind(store);
  vi.spyOn(store, "size").mockImplementation(async (slideshowId, hash) => {
    const written = await size(slideshowId, hash);
    return written === undefined ? undefined : written + by;
  });
}

describe.each([
  ["shorter", -1],
  ["longer", 1],
])("a stored picture whose file is %s than its row says", (_, by) => {
  it("answers 404 noSuchPicture on the share picture check", async () => {
    const library = libraryHarness();
    const id = await createLinkCopy(library, jpeg(1));
    const token = String(library.send("POST", shareOf(id), { body: {} }).json["token"]);
    const check = () => library.sendLater("GET", `/internal/share-picture/${token}/0`);
    expect((await check()).status).toBe(200);

    resizeFiles(library.pictureFiles, by);
    const answer = await check();

    expect([answer.status, answer.json["error"]]).toEqual([404, "noSuchPicture"]);
  });

  it("answers 404 noSuchPicture on the TV picture check", async () => {
    const tv = tvHarness();
    const id = await createLinkCopy(tv.library, jpeg(1));
    const { tvKey, remoteSecret } = tv.claimedSession();
    tv.send("POST", `/api/library/tv/${remoteSecret}/show`, { body: { slideshowId: id } });
    const check = () => tv.sendLater("GET", `/internal/tv-picture/${tvKey}/0`);
    expect((await check()).status).toBe(200);

    resizeFiles(tv.library.pictureFiles, by);
    const answer = await check();

    expect([answer.status, answer.json["error"]]).toEqual([404, "noSuchPicture"]);
  });
});

describe("the public document of a shared link copy", () => {
  it("has the pictures' sizes, but neither a hash nor the slideshow's id", async () => {
    const { library, id, token } = await sharedLinkCopy();

    const answer = library.send("GET", `/api/share/${token}`);

    expect(answer.status).toBe(200);
    const picture = {
      capturedAt: "2025-09-01T00:00:00.000Z",
      width: 1920,
      height: 1080,
      colours: { veil: "#404040", accent: "#C0C0C0" },
    };
    expect(answer.json["slideshow"]).toMatchObject({ title: "Herbst in Wien" });
    expect(answer.json["slideshow"]).toHaveProperty("pictures", [picture, picture]);
    for (const secret of [id, HASH_1, HASH_2, "storedPicture", "linkCopy"]) {
      expect(answer.text).not.toContain(secret);
    }
  });
});

describe("the picture check of a TV showing a link copy", () => {
  it("names the stored file, and answers 404 noSuchPicture for an unknown number", async () => {
    const tv = tvHarness();
    const id = await createLinkCopy(tv.library, jpeg(1));
    const { tvKey, remoteSecret } = tv.claimedSession();
    const shown = tv.send("POST", `/api/library/tv/${remoteSecret}/show`, {
      body: { slideshowId: id },
    });
    expect(shown.status).toBe(204);

    const stored = await tv.sendLater("GET", `/internal/tv-picture/${tvKey}/0`);
    const unknown = await tv.sendLater("GET", `/internal/tv-picture/${tvKey}/1`);

    expect([stored.status, stored.headers]).toEqual([200, { [STORED_PICTURE]: `${id}/${HASH_1}` }]);
    expect([unknown.status, unknown.json["error"]]).toEqual([404, "noSuchPicture"]);
  });
});
