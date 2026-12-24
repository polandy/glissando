import { describe, expect, it } from "vitest";
import type { StoredPicture } from "../../library/stored-slideshow";
import { createTranslator } from "../i18n/translator";
import { byCaptureTime, latestCaptured, similarGroupHeading } from "./set-aside-view";

const picture = (id: string, capturedAt: string): StoredPicture => ({
  id,
  capturedAt,
  width: 4,
  height: 3,
  fileName: `${id}.jpg`,
  colours: { veil: "#404040", accent: "#C0C0C0" },
});

const NOON = picture("noon", "2026-07-01T12:00:00Z");
const MORNING = picture("morning", "2026-07-01T08:00:00Z");
const EVENING = picture("evening", "2026-07-01T19:00:00Z");

describe("byCaptureTime", () => {
  it("orders the kept picture and the set-aside ones from the earliest to the latest", () => {
    expect(byCaptureTime(NOON, [EVENING, MORNING]).map(({ id }) => id)).toEqual([
      "morning",
      "noon",
      "evening",
    ]);
  });

  it("orders only the set-aside pictures when the kept one was removed", () => {
    expect(byCaptureTime(undefined, [EVENING, MORNING]).map(({ id }) => id)).toEqual([
      "morning",
      "evening",
    ]);
  });
});

describe("latestCaptured", () => {
  it("is the picture captured last", () => {
    expect(latestCaptured([NOON, EVENING, MORNING])).toBe(EVENING);
  });

  it("is nothing for no pictures", () => {
    expect(latestCaptured([])).toBeUndefined();
  });
});

describe("similarGroupHeading", () => {
  const german = createTranslator("de", "UTC");

  it("splits the heading around the time the group was taken", () => {
    const { before, when, after } = similarGroupHeading(german, true, MORNING, NOON);

    expect(before + when + after).toBe("Ähnlich · 01.07.2026 08:00–12:00 · das schärfste bleibt");
    expect(when).toBe("01.07.2026 08:00–12:00");
  });

  it("does not say the sharpest stays when it was removed", () => {
    const { before, when, after } = similarGroupHeading(german, false, MORNING, NOON);

    expect(before + when + after).toBe("Ähnlich · 01.07.2026 08:00–12:00");
  });
});
