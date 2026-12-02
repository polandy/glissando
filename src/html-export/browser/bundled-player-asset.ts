import type { PlayerAsset } from "../ports";

/** Own chunk, fetched on first export and precached for offline use (ADR-0005). */
export const bundledPlayerAsset: PlayerAsset = {
  load: async () => (await import("virtual:glissando-export-player")).default,
};
