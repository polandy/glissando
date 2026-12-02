/** Fine peaks so far (unread slices 0, so bars grow rightwards), no sound track, or unreadable. */
export type ClipSoundWave =
  | { readonly kind: "peaks"; readonly peaks: Float32Array }
  | { readonly kind: "no sound" }
  | { readonly kind: "unreadable" };

/** Reports each step to `onWave`; settles once read or soon after `signal` aborts, then stops. */
export type ReadClipPeaks = (
  blob: Blob,
  sourceMs: number,
  signal: AbortSignal,
  onWave: (wave: ClipSoundWave) => void,
) => Promise<void>;
