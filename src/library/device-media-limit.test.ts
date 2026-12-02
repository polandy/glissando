import { describe, expect, it } from "vitest";
import {
  deviceMediaLimitBytes,
  MIN_DEVICE_MEDIA_LIMIT_BYTES,
  UNKNOWN_MEMORY_LIMIT_BYTES,
} from "./device-media-limit";
import { MAX_VIDEO_BYTES } from "./own-video";

const MiB = 1024 ** 2;

describe("deviceMediaLimitBytes", () => {
  it.each([
    [8, 1024 * MiB],
    [4, 512 * MiB],
    [2, 256 * MiB],
    [1, 128 * MiB],
    [0.5, MIN_DEVICE_MEDIA_LIMIT_BYTES],
  ])("takes one eighth of %s GiB of memory", (deviceMemory, expected) => {
    expect(deviceMediaLimitBytes(deviceMemory)).toBe(expected);
  });

  it("never exceeds the video bound or falls under the floor", () => {
    expect(deviceMediaLimitBytes(64)).toBe(MAX_VIDEO_BYTES);
    expect(deviceMediaLimitBytes(0.25)).toBe(MIN_DEVICE_MEDIA_LIMIT_BYTES);
  });

  it.each([undefined, 0, -1, Number.NaN])("falls back to a safe default for %s", (deviceMemory) => {
    expect(deviceMediaLimitBytes(deviceMemory)).toBe(UNKNOWN_MEMORY_LIMIT_BYTES);
  });
});
