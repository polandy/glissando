import type { SampleTrackId } from "./sample-tracks";

// Order breaks a tie; the festive and epic songs are left out (ADR-0067).
const SUGGESTION_POOL: readonly SampleTrackId[] = [
  "before-the-world-awakens",
  "morning-latitude",
  "through-the-rain-slicked-glass",
  "seven-floors-above",
  "top-down-cruising",
  "hold-the-frame",
];

export interface SuggestSongInput {
  readonly onDevice: ReadonlySet<SampleTrackId>;
  /** The sample songs of the slideshows in the library, one entry per use. */
  readonly usedBefore: readonly SampleTrackId[];
  readonly online: boolean;
}

export function suggestSong({
  onDevice,
  usedBefore,
  online,
}: SuggestSongInput): SampleTrackId | null {
  const candidates = online ? SUGGESTION_POOL : SUGGESTION_POOL.filter((id) => onDevice.has(id));
  const uses = (id: SampleTrackId): number => usedBefore.filter((used) => used === id).length;
  // toSorted is stable, so a tie keeps the pool's order.
  return candidates.toSorted((a, b) => uses(a) - uses(b))[0] ?? null;
}
