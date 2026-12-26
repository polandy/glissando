import { createHash } from "node:crypto";
import type { ServerDocument } from "../../src/server-library/server-document";
import { sampleDocument, type libraryHarness } from "./library-harness";

const SLIDESHOWS = "/api/library/slideshows";
export const LINK_COPIES = `${SLIDESHOWS}?kind=linkCopy`;

/** Bytes that start like a JPEG; another `fill`, another picture. */
export const jpeg = (fill: number) => new Uint8Array([0xff, 0xd8, 0xff, fill]);
export const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** The sample document, its pictures the files `hashes` stored on the server. */
export function documentStoring(...hashes: readonly string[]): ServerDocument {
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

/** Creates a link copy of `pictures`, uploaded in this order, and answers its id. */
export async function createLinkCopy(
  library: ReturnType<typeof libraryHarness>,
  ...pictures: readonly Uint8Array[]
): Promise<string> {
  const id = String(library.send("POST", LINK_COPIES, { body: documentStoring() }).json["id"]);
  for (const bytes of pictures) {
    await library.sendLater("PUT", `${SLIDESHOWS}/${id}/pictures/${sha256(bytes)}`, {
      body: bytes,
      headers: { "content-type": "image/jpeg" },
    });
  }
  const replaced = library.send("PUT", `${SLIDESHOWS}/${id}`, {
    body: documentStoring(...pictures.map(sha256)),
    headers: { "if-match": '"1"' },
  });
  if (replaced.status !== 200) throw new Error(`storing failed: ${replaced.text}`);
  return id;
}
