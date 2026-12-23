import { describe, expect, it } from "vitest";
import {
  checkSlideshowMotion,
  InvalidSlideshowMotionError,
  SLIDESHOW_MOTIONS,
} from "./slideshow-motion";

describe("checkSlideshowMotion", () => {
  it.each(SLIDESHOW_MOTIONS)("accepts %s", (motion) => {
    expect(checkSlideshowMotion(motion, "slideshow s1")).toBe(motion);
  });

  it.each([["automatic"], ["calm"], [""], [0.5], [null]])(
    "refuses %j, naming the field, the value and the choices",
    (value) => {
      expect(() => checkSlideshowMotion(value, "slideshow s1")).toThrow(
        InvalidSlideshowMotionError,
      );
      expect(() => checkSlideshowMotion(value, "slideshow s1")).toThrow(
        `slideshow s1 motion: expected one of gentle, strong, none, got ${JSON.stringify(value)}`,
      );
    },
  );
});
