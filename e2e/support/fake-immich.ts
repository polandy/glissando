import type { Page, Route } from "@playwright/test";
import { readFileSync } from "node:fs";

/** An asset as Immich's search lists it; only the fields the case changes are typed. */
interface ImmichAsset {
  readonly id: string;
  readonly originalFileName: string;
  readonly localDateTime: string;
}

interface ImmichSearch {
  readonly assets: { readonly items: ImmichAsset[]; readonly nextPage: string | null };
}
/** A recorded answer of a real Immich (`src/immich/fixtures`). */
export function fixture<Answer>(name: string): Answer {
  const bytes = readFileSync(new URL(`../../src/immich/fixtures/${name}.json`, import.meta.url));
  return JSON.parse(new TextDecoder().decode(bytes)) as Answer;
}

const FACES_ALBUM_ID = "2652da63-9fe6-4c6d-b527-fc2b01107d00";

/** The recorded first page plus a landscape a day earlier, so a range has a photo between. */
function libraryPage(): ImmichSearch {
  const page = fixture<ImmichSearch>("search-all-page-1");
  const [, , landscape] = page.assets.items;
  if (landscape === undefined) throw new Error("the recorded page has three photos");
  const earlier: ImmichAsset = {
    ...landscape,
    id: "8e726f72-b602-4950-9d3c-95df4c1cc362",
    originalFileName: "land1_lake.jpg",
    localDateTime: "2019-07-01T10:00:00.000Z",
  };
  return { assets: { items: [...page.assets.items, earlier], nextPage: null } };
}

/** What the fake Glissando route saw: every request's headers and the photos asked for faces. */
interface ImmichTraffic {
  readonly headers: Record<string, string>[];
  readonly facesAsked: Set<string>;
}

/** A fake Immich behind `/immich/` from the recorded fixtures; only the faces album has faces. */
export async function fakeImmich(page: Page, photo: () => Uint8Array): Promise<ImmichTraffic> {
  const albumPhotos = fixture<ImmichSearch>("search-album");
  const faceIds = new Set(albumPhotos.assets.items.map(({ id }) => id));
  const traffic: ImmichTraffic = { headers: [], facesAsked: new Set() };
  await page.route("**/immich/**", async (route: Route) => {
    const request = route.request();
    traffic.headers.push(await request.allHeaders());
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/immich\//, "");
    if (path === "api/server/version") return route.fulfill({ json: fixture("server-version") });
    if (path === "api/albums") return route.fulfill({ json: fixture("albums") });
    // The optional-permission probes of the status check.
    if (path === "api/timeline/buckets" || path === "api/view/folder/unique-paths") {
      return route.fulfill({ json: [] });
    }
    if (path === "api/people") return route.fulfill({ json: { people: [], hasNextPage: false } });
    if (path === "api/search/metadata") {
      const query = request.postDataJSON() as { albumIds?: string[] };
      const answer = query.albumIds?.includes(FACES_ALBUM_ID) ? albumPhotos : libraryPage();
      return route.fulfill({ json: answer });
    }
    if (path === "api/faces") {
      const photoId = url.searchParams.get("id") ?? "";
      traffic.facesAsked.add(photoId);
      return route.fulfill({ json: faceIds.has(photoId) ? fixture("faces-one") : [] });
    }
    if (/^api\/assets\/[^/]+\/(thumbnail|original)$/.test(path)) {
      return route.fulfill({ contentType: "image/jpeg", body: photo() });
    }
    return route.fulfill({ status: 404 });
  });
  return traffic;
}
