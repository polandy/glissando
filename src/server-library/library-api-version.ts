/** The library API's version, which the server answers in the discovery as `apiVersion`. */
export const LIBRARY_API_VERSION = 1;

/** The oldest app API version this server serves, answered in the discovery as `minClient`. */
export const OLDEST_CLIENT_API_VERSION = 1;

/** The API version this app speaks; it moves independently of the server's own pair above. */
const CLIENT_API_VERSION = 1;

/** The oldest server API version this app works with. */
const OLDEST_SERVER_API_VERSION = 1;

/** Which side has to update when the two do not fit. */
export type ApiMismatch = "clientTooOld" | "serverTooOld";

/** Why the app and the server do not fit, or `undefined` when they do. */
export function apiMismatch(
  server: { readonly apiVersion: number; readonly minClient: number },
  client: { readonly version: number; readonly oldestServer: number } = {
    version: CLIENT_API_VERSION,
    oldestServer: OLDEST_SERVER_API_VERSION,
  },
): ApiMismatch | undefined {
  if (client.version < server.minClient) return "clientTooOld";
  if (server.apiVersion < client.oldestServer) return "serverTooOld";
  return undefined;
}

/** A server from before the handshake announces neither field, which is version 1. */
const UNANNOUNCED_API_VERSION = 1;

/** The version a discovery field announces; `undefined` when it is no whole number. */
export function announcedApiVersion(field: unknown): number | undefined {
  if (field === undefined) return UNANNOUNCED_API_VERSION;
  return Number.isInteger(field) ? (field as number) : undefined;
}
