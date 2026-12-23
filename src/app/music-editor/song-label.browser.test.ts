import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { mountWithTranslator } from "../testing/mount-with-translator";
import type { PlaylistSongView } from "./playlist-view";
import SongLabel from "./SongLabel.svelte";

let unmounts: (() => void)[] = [];
afterEach(() => {
  for (const unmount of unmounts) unmount();
  unmounts = [];
});

const SONG: PlaylistSongView = {
  id: "a",
  number: 1,
  fileName: "a.wav",
  durationMs: 60_000,
  excerptMs: 60_000,
  trimmed: false,
  atMs: 0,
  laneAtMs: 0,
  laneMs: 60_000,
  reached: true,
  volumeBadge: { kind: "none" },
};

describe("SongLabel", () => {
  it("puts each line of a two-line detail on its own line", () => {
    const detail = createRawSnippet(() => ({
      render: () => `<span style="display: contents"><small>1:00</small><small>new</small></span>`,
    }));
    const mounted = mountWithTranslator(SongLabel, { song: SONG, detail });
    unmounts.push(mounted.destroy);
    const [first, second] = [...mounted.target.querySelectorAll("small")].map((line) =>
      line.getBoundingClientRect(),
    );
    if (first === undefined || second === undefined) throw new Error("no two detail lines");

    expect(second.top).toBeGreaterThanOrEqual(first.bottom);
  });
});
