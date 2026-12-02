import { describe, expect, it } from "vitest";
import { lookSwatchColour } from "./look-swatch-colour";

describe("lookSwatchColour", () => {
  it("shows no swatch for None, which has no grade to show", () => {
    expect(lookSwatchColour("none")).toBeNull();
  });

  it("grades the neutral reference grey through warm's own matrix and curve", () => {
    // Matrix .565/.518/.43, curve .595/.528/.4028, ×255 rounded: 152, 135, 103.
    expect(lookSwatchColour("warm")).toBe("rgb(152 135 103)");
  });

  it("grades the same reference grey differently under a different look", () => {
    expect(lookSwatchColour("cool")).toBe("rgb(112 135 159)");
  });
});
