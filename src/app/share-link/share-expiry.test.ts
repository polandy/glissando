import { describe, expect, it } from "vitest";
import { DEFAULT_SHARE_EXPIRY, SHARE_EXPIRY_CHOICES, secondsOfExpiry } from "./share-expiry";

describe("the share expiry choices", () => {
  it("default to a link that never expires", () => {
    expect(secondsOfExpiry(DEFAULT_SHARE_EXPIRY)).toBeNull();
  });

  it("give a day, a week and a month in seconds", () => {
    expect(SHARE_EXPIRY_CHOICES.map(({ id }) => secondsOfExpiry(id))).toEqual([
      null,
      86_400,
      604_800,
      2_592_000,
    ]);
  });
});
