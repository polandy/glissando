import { MAX_VIDEO_BYTES } from "./own-video";

const MiB = 1024 ** 2;
const GiB = 1024 ** 3;
/** One eighth of the device's memory is the most one medium may take. */
const MEMORY_SHARE = 1 / 8;
/** Browsers without `deviceMemory` (Safari, Firefox) include phones; assume a modest one. */
export const UNKNOWN_MEMORY_LIMIT_BYTES = 512 * MiB;
export const MIN_DEVICE_MEDIA_LIMIT_BYTES = 64 * MiB;

/**
 * The largest single medium (a video, a file entry) this device takes in: media are held whole in
 * memory while they are read, stored and checked. `gib` is `navigator.deviceMemory`, undefined
 * outside Chromium.
 */
export function deviceMediaLimitBytes(gib: number | undefined): number {
  if (gib === undefined || !Number.isFinite(gib) || gib <= 0) {
    return UNKNOWN_MEMORY_LIMIT_BYTES;
  }
  const limit = Math.floor(gib * GiB * MEMORY_SHARE);
  return Math.min(MAX_VIDEO_BYTES, Math.max(MIN_DEVICE_MEDIA_LIMIT_BYTES, limit));
}

/** `deviceMemory` is missing from the DOM typings: Chromium only. */
interface MemoryNavigator {
  readonly deviceMemory?: number;
}

export function navigatorDeviceMemory(navigator: object): number | undefined {
  return (navigator as MemoryNavigator).deviceMemory;
}
