type RequestLike = Pick<Request, "url" | "mode">;

export interface CachePort {
  match(url: string): Promise<Response | undefined>;
}

export interface RespondPorts<R extends RequestLike> {
  /** The cached `index.html` a navigation is answered with unless it names a cached file. */
  readonly indexUrl: string;
  /** Current version's first, then the previous, so a tab still on that version finds its files. */
  caches(): Promise<readonly CachePort[]>;
  fetch(request: R): Promise<Response>;
}

const NAVIGATION: RequestMode = "navigate";
const GET = "GET";
/** The self-hosted install's route to Immich, relative to the app (ADR-0013). */
const IMMICH_ROUTE = "immich/";
/** Server routes: library and share API `api/`, shared pages `s/`, TV `tv`, remote `r/`. */
const SERVER_ROUTES = ["api", "s", "r", "tv"] as const;

/** Only the app's reads in scope; navigations get the app; Immich/server routes never cached. */
export function answersRequest(request: Pick<Request, "method" | "url">, scope: string): boolean {
  const url = new URL(request.url);
  const immichRoute = new URL(IMMICH_ROUTE, scope);
  const isServerRoute = SERVER_ROUTES.some((route) => {
    const { pathname } = new URL(route, scope);
    return url.pathname === pathname || url.pathname.startsWith(`${pathname}/`);
  });
  return (
    request.method === GET &&
    url.href.startsWith(scope) &&
    !url.pathname.startsWith(immichRoute.pathname) &&
    !isServerRoute
  );
}

/** Cache first (ADR-0005); a navigation gets the cached file it names, else the app. */
export async function respond<R extends RequestLike>(
  request: R,
  ports: RespondPorts<R>,
): Promise<Response> {
  const caches = await ports.caches();
  const urls = request.mode === NAVIGATION ? [request.url, ports.indexUrl] : [request.url];
  for (const url of urls) {
    for (const cache of caches) {
      const cached = await cache.match(url);
      if (cached !== undefined) {
        return cached;
      }
    }
  }
  return ports.fetch(request);
}
