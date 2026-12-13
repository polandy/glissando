import { describe, expect, it } from "vitest";
import { tileStamps } from "./tile-stamps";

const format = {
  date: (iso: string) => iso.slice(0, 10),
  time: (iso: string) => iso.slice(11, 16),
};

describe("tileStamps", () => {
  it("shows the time on every tile when all pictures share one day", () => {
    expect(tileStamps(["2026-12-02T10:00", "2026-12-02T11:30"], format)).toEqual([
      "10:00",
      "11:30",
    ]);
  });

  it("shows the date only on the first tile and where the day changes", () => {
    expect(
      tileStamps(
        ["2026-12-02T10:00", "2026-12-02T11:00", "2026-12-03T09:00", "2026-12-03T10:00"],
        format,
      ),
    ).toEqual(["2026-12-02", "", "2026-12-03", ""]);
  });

  it("has nothing for no pictures", () => {
    expect(tileStamps([], format)).toEqual([]);
  });
});
