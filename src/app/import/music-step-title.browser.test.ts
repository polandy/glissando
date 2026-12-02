import "../../styles/tokens.css";
import "../../styles/base.css";
import { afterEach, describe, expect, it } from "vitest";
import { titleForCaptureRange } from "../../compose";
import { withTwoPictures } from "./testing/import-session-fixtures";
import { mountMusicStep } from "./testing/music-step-rig";
import { buttonNamed } from "../testing/by-role";

let unmounts: (() => void)[] = [];
afterEach(() => {
  for (const unmount of unmounts) unmount();
  unmounts = [];
});

// The fixture's pictures were taken on 2025-07-01 and 2025-08-02.
const SUMMER_DATES = ["2025-07-01T10:00:00Z", "2025-08-02T10:00:00Z"];
const SUMMER_TITLE = titleForCaptureRange(SUMMER_DATES, "en");

function mountStep(...args: Parameters<typeof mountMusicStep>) {
  const rig = mountMusicStep(...args);
  unmounts.push(rig.destroy);
  return rig;
}

describe("MusicStep, the slideshow's title", () => {
  it("has no title field and creates with the automatic title", async () => {
    const { session } = await withTwoPictures();
    const { target, created } = mountStep(session);

    expect(target.querySelector("input[type=text]")).toBeNull();
    buttonNamed(target, "Create without music").click();

    expect(created).toEqual([SUMMER_TITLE]);
  });

  it("creates with a title no other slideshow has", async () => {
    const { session } = await withTwoPictures();
    const { target, created } = mountStep(session, [
      { title: SUMMER_TITLE, capturedAt: SUMMER_DATES },
    ]);

    buttonNamed(target, "Create without music").click();

    expect(created).toEqual([`${SUMMER_TITLE} · 2`]);
  });
});
