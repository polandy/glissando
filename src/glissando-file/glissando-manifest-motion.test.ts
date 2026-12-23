import { describe, expect, it } from "vitest";
import { MOTION_FROM_VERSION } from "./glissando-manifest";
import { readManifest } from "./read-manifest";
import { BASE_MANIFEST } from "./testing/manifest-schema-fixtures";

/** A manifest of `formatVersion` whose slideshow has `motion`; `undefined` leaves it out. */
const written = (motion: unknown, formatVersion = MOTION_FROM_VERSION): string =>
  JSON.stringify({
    ...BASE_MANIFEST,
    formatVersion,
    slideshow: { ...BASE_MANIFEST.slideshow, motion },
  });

describe("the slideshow's motion in the .glissando file", () => {
  it("is carried from format version 24 on, a key no older file may have", () => {
    expect(MOTION_FROM_VERSION).toBe(24);
    expect(readManifest(written("gentle"))).toMatchObject({
      kind: "ok",
      manifest: { slideshow: { motion: "gentle" } },
    });
    expect(readManifest(written(undefined, 23)).kind).toBe("ok");
    expect(readManifest(written("gentle", 23)).kind).toBe("damaged");
  });

  it("names a bad motion value's path, its value and what is expected", () => {
    expect(readManifest(written("calm"))).toEqual({
      kind: "damaged",
      reason: 'glissando.json slideshow.motion: expected one of gentle, strong, none, got "calm"',
    });
  });
});
