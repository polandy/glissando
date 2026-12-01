/** The decoder could not read the music, so there is no FLAC copy of it. */
export class UnconvertibleMusicError extends Error {
  constructor(
    readonly fileName: string,
    options?: ErrorOptions,
  ) {
    super(`the music file "${fileName}" could not be converted to FLAC`, options);
    this.name = "UnconvertibleMusicError";
  }
}

/** Progress runs 0..1; rejects with `UnconvertibleMusicError` or an `AbortError` (ADR-0020). */
export type ConvertMusic = (
  file: File,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
) => Promise<File>;
