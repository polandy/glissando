import { describe, expect, it } from "vitest";
import { initialOf } from "./initial-of";

describe("initialOf", () => {
  it("returns what the reader returns", () => {
    expect(initialOf(() => 42)).toBe(42);
  });

  it("calls the reader exactly once", () => {
    let calls = 0;
    initialOf(() => ++calls);
    expect(calls).toBe(1);
  });
});
