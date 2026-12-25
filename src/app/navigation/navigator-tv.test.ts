import { describe, expect, it } from "vitest";
import { FakeHistory } from "../testing/fake-history";
import { Navigator, type Route } from "./navigator";
import { openTvRemote } from "./open-tv-remote";
import { parseRoute } from "./route";

const START: Route = { screen: "start" };
const SHOW: Route = { screen: "slideshow", slideshowId: "s1" };
const TV: Route = { screen: "tv", slideshowId: "s1" };
const OTHER: Route = { screen: "slideshow", slideshowId: "s2" };

function openedOn(...entries: Route[]) {
  const history = new FakeHistory([START]);
  const navigator = new Navigator(history);
  for (const entry of entries) navigator.open(entry);
  return { history, navigator };
}

describe("Navigator, the TV's remote", () => {
  it("opens the remote below its slideshow and goes back to it", () => {
    const { history, navigator } = openedOn(SHOW);

    openTvRemote(navigator, "s1");
    expect(navigator.route).toEqual(TV);
    expect(history.entries).toEqual([START, SHOW, TV]);

    navigator.back();
    history.deliverPop();
    expect(navigator.route).toEqual(SHOW);
  });

  it("has no secret in the address", () => {
    expect(parseRoute({ ...TV, secret: "r7Rk2vN8xT4mWp1Lc9Hb3A" })).toEqual(TV);
  });

  it.each([
    ["another slideshow's screen", [OTHER]],
    ["the library", []],
  ])("puts the shown slideshow's screen below the remote opened from %s", (_from, entries) => {
    const { history, navigator } = openedOn(...entries);

    openTvRemote(navigator, "s1");
    history.deliverAllPops();

    expect(navigator.route).toEqual(TV);
    expect(history.entries).toEqual([START, SHOW, TV]);
  });

  it("falls back to the slideshow after a reload, which forgot the remote", () => {
    expect(new Navigator(new FakeHistory([START, SHOW, TV])).route).toEqual(SHOW);
  });

  it("reads a remote without a slideshow id as unknown", () => {
    expect(parseRoute({ screen: "tv" })).toBeNull();
  });
});
