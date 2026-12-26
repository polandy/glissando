import { describe, expect, it, vi } from "vitest";
import { readArguments } from "./matrix.mjs";
import { createRecorder, reportFailures } from "./record.mjs";

const FLOWS = ["start", "player"];

describe("the screenshot tour's arguments", () => {
  it("covers four screenshot widths and the check-only 412 px, light and dark", () => {
    const { widths, themes } = readArguments([], FLOWS);

    expect(widths.map(({ width, shoot }) => [width, shoot])).toEqual([
      [320, true],
      [390, true],
      [412, false],
      [820, true],
      [1280, true],
    ]);
    expect(themes).toEqual(["light", "dark"]);
  });

  it("narrows to one flow, width and theme", () => {
    const chosen = readArguments(["--only", "player", "--width", "820", "--theme", "dark"], FLOWS);

    expect(chosen.only).toBe("player");
    expect(chosen.narrowedToOne).toBe(true);
    expect(chosen.widths.map(({ width }) => width)).toEqual([820]);
    expect(chosen.themes).toEqual(["dark"]);
  });

  it.each(["--only", "--width", "--theme"])("refuses an unknown value for %s", (flag) => {
    expect(() => readArguments([flag, "nothing"], FLOWS)).toThrow(`${flag} must be one of`);
  });
});

describe("the screenshot tour's failure list", () => {
  it("names a failed step with its flow, width and theme and turns the exit code to 1", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const recorder = createRecorder({
      page: {},
      flow: "player",
      size: { width: 390 },
      theme: "dark",
      muted: false,
    });
    expect(reportFailures()).toBe(0);

    await recorder.step("delete", () => Promise.reject(new Error("no such button")));

    expect(reportFailures()).toBe(1);
    expect(log).toHaveBeenCalledWith("- player / delete (390, dark): no such button");
    log.mockRestore();
  });
});
