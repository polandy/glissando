import { describe, expect, it } from "vitest";
import { middleEllipsis } from "./middle-ellipsis";

describe("middleEllipsis", () => {
  it("leaves a short name alone", () => {
    expect(middleEllipsis("Sommer.mp3", 24)).toBe("Sommer.mp3");
  });

  it("cuts the middle and keeps the start and the extension", () => {
    const shortened = middleEllipsis("sommerliedchen-am-see-2025.wav", 20);

    expect(shortened).toHaveLength(20);
    expect(shortened.startsWith("sommerl")).toBe(true);
    expect(shortened.endsWith("2025.wav")).toBe(true);
    expect(shortened).toContain("…");
  });

  it("counts a character outside the basic plane once", () => {
    const shortened = middleEllipsis("🎵".repeat(30), 10);

    expect([...shortened]).toHaveLength(10);
  });
});
