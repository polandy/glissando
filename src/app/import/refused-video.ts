import type { VideoRefusal } from "../../import/video-refusal";

/** A video the import did not take in, and why. */
export interface RefusedVideo {
  readonly fileName: string;
  readonly reason: VideoRefusal;
}
