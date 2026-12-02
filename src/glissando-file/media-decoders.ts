/** The type of every thumbnail `MediaDecoders.thumbnail` makes. */
export const MADE_THUMBNAIL_TYPE = "image/jpeg";

/** A file unlike what its name and manifest say is refused, not only checksummed (ADR-0038). */
export interface MediaDecoders {
  /** A picture's decoded pixel size; null when it does not decode. */
  picture(picture: Blob): Promise<{ readonly width: number; readonly height: number } | null>;
  /** Whether a song decodes. */
  music(song: Blob): Promise<boolean>;
  /** Whether this browser loads a clip's metadata. */
  clip(clip: Blob): Promise<boolean>;
  /** A thumbnail of `MADE_THUMBNAIL_TYPE` made from a picture that decoded, for a file without its own. */
  thumbnail(picture: Blob): Promise<Blob>;
}
