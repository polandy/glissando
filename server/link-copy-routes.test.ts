import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ServerDocument } from "../src/server-library/server-document";
import { libraryHarness, sampleDocument, type TestResponse } from "./testing/library-harness";

const SLIDESHOWS = "/api/library/slideshows";
const LINK_COPIES = `${SLIDESHOWS}?kind=linkCopy`;
const at = (id: string) => `${SLIDESHOWS}/${id}`;
const FIRST = { "if-match": '"1"' };

const jpeg = (fill: number) => new Uint8Array([0xff, 0xd8, 0xff, fill]);
const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const HASH_1 = sha256(jpeg(1));
const HASH_2 = sha256(jpeg(2));

/** The sample document, its pictures the files `hashes` stored on the server. */
function documentStoring(...hashes: readonly string[]): ServerDocument {
  const document = sampleDocument();
  const pictures = document.slideshow.pictures.flatMap((picture) =>
    hashes.map((hash) => ({
      ...picture,
      immichAssetId: undefined,
      storedPicture: { sha256: hash },
    })),
  );
  return { ...document, slideshow: { ...document.slideshow, pictures } };
}

function expectRefusal(response: TestResponse, status: number, error: string): void {
  expect([response.status, response.json["error"]]).toEqual([status, error]);
}

/** The harness with a link copy that has no picture yet. */
function withLinkCopy() {
  const library = libraryHarness();
  const created = library.send("POST", LINK_COPIES, { body: documentStoring() });
  expect(created.status).toBe(201);
  const id = String(created.json["id"]);
  const upload = async (bytes: Uint8Array) => {
    const answer = await library.sendLater("PUT", `${at(id)}/pictures/${sha256(bytes)}`, {
      body: bytes,
      headers: { "content-type": "image/jpeg" },
    });
    expect(answer.status).toBe(201);
  };
  const replace = (document: ServerDocument) =>
    library.send("PUT", at(id), { body: document, headers: FIRST });
  return { library, id, upload, replace };
}

describe("a link copy", () => {
  it("creates a link copy and keeps it out of the list", async () => {
    const { library, id } = withLinkCopy();
    const ordinary = library.create();

    const listed = library.send("GET", SLIDESHOWS).json["slideshows"] as { id: string }[];

    expect(listed.map((slideshow) => slideshow.id)).toEqual([ordinary]);
    const read = library.send("GET", at(id));
    expect(read.status).toBe(200);
    expect(read.json["document"]).toEqual(documentStoring());
    expect((await library.sendLater("DELETE", at(id))).status).toBe(204);
    expect(library.send("GET", at(id)).status).toBe(404);
  });

  it.each(["", "slideshow", "LinkCopy", "linkCopy&kind=linkCopy"])(
    "refuses the kind %j with 400 and creates nothing",
    (kind) => {
      const library = libraryHarness();
      const refused = library.send("POST", `${SLIDESHOWS}?kind=${kind}`, {
        body: documentStoring(),
      });
      expectRefusal(refused, 400, "invalidKind");
      const ordinary = library.create();
      expect(library.send("GET", SLIDESHOWS).json["slideshows"]).toMatchObject([{ id: ordinary }]);
    },
  );

  it("refuses stored pictures in an ordinary slideshow", () => {
    const library = libraryHarness();
    const created = library.send("POST", SLIDESHOWS, { body: documentStoring(HASH_1) });
    expectRefusal(created, 400, "mixedPictures");

    const id = library.create();
    const replaced = library.send("PUT", at(id), { body: documentStoring(HASH_1), headers: FIRST });
    expectRefusal(replaced, 400, "mixedPictures");
    expect(library.send("GET", at(id)).json["document"]).toEqual(sampleDocument());
  });

  it("refuses an ordinary slideshow without pictures", () => {
    const library = libraryHarness();
    const created = library.send("POST", SLIDESHOWS, { body: documentStoring() });
    expectRefusal(created, 400, "invalidDocument");
  });

  it("refuses Immich pictures in a link copy", async () => {
    const { library, id, upload, replace } = withLinkCopy();
    const created = library.send("POST", LINK_COPIES, { body: sampleDocument() });
    expectRefusal(created, 400, "mixedPictures");

    await upload(jpeg(1));
    const stored = documentStoring(HASH_1);
    const pictures = [...stored.slideshow.pictures, ...sampleDocument().slideshow.pictures];
    const replaced = replace({ ...stored, slideshow: { ...stored.slideshow, pictures } });
    expectRefusal(replaced, 400, "mixedPictures");
    expect(replaced.json["detail"]).toContain("slideshow.pictures[1]");
    expect(library.send("GET", at(id)).json["revision"]).toBe(1);
  });

  it("refuses a document that names a picture not yet stored, and lists what is missing", async () => {
    const { library, id, upload, replace } = withLinkCopy();
    const neverStored = "f".repeat(64);
    await upload(jpeg(1));

    const refused = replace(documentStoring(HASH_1, HASH_2, neverStored, HASH_2));

    expect(refused.status).toBe(409);
    expect(refused.json).toMatchObject({
      error: "missingPictures",
      missing: [HASH_2, neverStored],
    });
    expect(library.send("GET", at(id)).json["revision"]).toBe(1);
  });

  it("refuses to create a link copy that already names a picture, even one another copy stores", async () => {
    const { library, upload } = withLinkCopy();
    await upload(jpeg(1));

    const refused = library.send("POST", LINK_COPIES, { body: documentStoring(HASH_1) });

    expect(refused.status).toBe(409);
    expect(refused.json).toMatchObject({ error: "missingPictures", missing: [HASH_1] });
  });

  it("answers 404 to replacing a deleted link copy, with stored pictures or none", async () => {
    const { library, id, replace } = withLinkCopy();
    expect((await library.sendLater("DELETE", at(id))).status).toBe(204);

    expectRefusal(replace(documentStoring(HASH_1)), 404, "notFound");
    expectRefusal(replace(documentStoring()), 404, "notFound");
  });

  it("accepts it once the pictures are stored", async () => {
    const { library, id, upload, replace } = withLinkCopy();
    await upload(jpeg(1));
    await upload(jpeg(2));
    const document = documentStoring(HASH_1, HASH_2, HASH_1);

    const replaced = replace(document);

    expect(replaced.status).toBe(200);
    expect(replaced.json).toEqual({ revision: 2 });
    expect(library.send("GET", at(id)).json["document"]).toEqual(document);
    const focus = library.send("GET", `${at(id)}/focus`);
    expect(focus.status).toBe(200);
    expect(focus.json).toEqual({ focus: {} });
    expect(library.send("GET", SLIDESHOWS).json).toEqual({ slideshows: [] });
  });
});
