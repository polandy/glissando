import type { ImmichClient, ImmichPhoto } from "../immich/immich-client";

const FIRST_PAGE = 1;

/** The whole album, page by page: a frame deals from all of it, so no partial loading state. */
export async function fetchAlbumPictures(
  client: Pick<ImmichClient, "photos">,
  albumId: string,
): Promise<readonly ImmichPhoto[]> {
  const pictures: ImmichPhoto[] = [];
  let page = FIRST_PAGE;
  for (;;) {
    const result = await client.photos({ page, source: { kind: "album", albumId } });
    pictures.push(...result.photos);
    if (result.nextPage === null) {
      return pictures;
    }
    page = result.nextPage;
  }
}
