import { FINE_PEAK_COUNT } from "./waveform-peaks";

/** Slices take the loudest hop they overlap, so few hops repeat rather than leave gaps. */
export function finePeaksFromHops(hopPeaks: Float32Array): Float32Array {
  const hopCount = hopPeaks.length;
  return Float32Array.from({ length: FINE_PEAK_COUNT }, (_, slice) => {
    const from = Math.floor((slice * hopCount) / FINE_PEAK_COUNT);
    const to = Math.min(
      hopCount,
      Math.max(from + 1, Math.ceil(((slice + 1) * hopCount) / FINE_PEAK_COUNT)),
    );
    let peak = 0;
    for (let hop = from; hop < to; hop += 1) {
      peak = Math.max(peak, hopPeaks[hop] ?? 0);
    }
    return peak;
  });
}
