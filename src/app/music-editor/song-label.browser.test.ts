import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import { mountWithTranslator } from "../testing/mount-with-translator";
import type { PlaylistSongView } from "./playlist-view";
import SongLabel from "./SongLabel.svelte";
import "../../styles/tokens.css";
import "../../styles/base.css";

let unmounts: (() => void)[] = [];
afterEach(() => {
  for (const unmount of unmounts) unmount();
  unmounts = [];
  document.documentElement.removeAttribute("data-theme");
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

/** A token's colour in the form getComputedStyle reports it. */
function tokenColour(token: string): string {
  const probe = document.createElement("div");
  probe.style.color = `var(${token})`;
  document.body.append(probe);
  const colour = getComputedStyle(probe).color;
  probe.remove();
  return colour;
}

function badgeOf(song: PlaylistSongView): CSSStyleDeclaration {
  const mounted = mountWithTranslator(SongLabel, { song });
  unmounts.push(mounted.destroy);
  const badge = mounted.target.querySelector(".title span");
  if (badge === null) throw new Error("no badge");
  return getComputedStyle(badge);
}

const BADGES = [
  { badge: "Sample", song: { ...SONG, sampleTrack: "calm" }, fill: "--gl-hover" },
  { badge: "Chosen for you", song: { ...SONG, chosenForYou: true }, fill: "--gl-accent-tint" },
] as const;

describe("SongLabel", () => {
  describe.each(["light", "dark"])("in the %s theme", (theme) => {
    it.each(BADGES)("writes the $badge badge in ink on $fill", ({ song, fill }) => {
      document.documentElement.setAttribute("data-theme", theme);

      const style = badgeOf(song);

      expect(style.color).toBe(tokenColour("--gl-ink"));
      expect(style.backgroundColor).toBe(tokenColour(fill));
    });
  });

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
