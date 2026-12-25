/** Rejects with `ServerLibraryUnavailableError` or `TvRefusedError` (tv_remote/HTTP_API.md). */
export interface TvClient {
  /** Claims the code a TV shows and answers the remote's secret. */
  claim(code: string): Promise<string>;
  /** Makes the TV play the slideshow from the start. */
  show(remoteSecret: string, slideshowId: string): Promise<void>;
  /** Ends the session; one that already ended stays ended. */
  disconnect(remoteSecret: string): Promise<void>;
}

export const TOO_MANY_ATTEMPTS = "tooManyAttempts";

/** `noSuchTv`: the session ended; `boundToLink`: it plays a shared link and nothing else. */
export type TvRefusal =
  "noSuchCode" | typeof TOO_MANY_ATTEMPTS | "noSuchTv" | "notFound" | "boundToLink";

export class TvRefusedError extends Error {
  constructor(
    request: string,
    readonly refusal: TvRefusal,
  ) {
    super(`the Glissando server refused ${request}: ${refusal}`);
    this.name = "TvRefusedError";
  }
}
