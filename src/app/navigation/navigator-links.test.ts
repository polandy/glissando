import { describe, expect, it } from "vitest";
import { FakeHistory } from "../testing/fake-history";
import { Navigator } from "./navigator";
import { LINKS_ROUTE, SETTINGS_ROUTE, START_ROUTE } from "./route";

function openLinks() {
  const history = new FakeHistory();
  const navigator = new Navigator(history);
  navigator.open(SETTINGS_ROUTE);
  navigator.open(LINKS_ROUTE);
  return { history, navigator };
}

describe("the links step of the settings", () => {
  it("is a history entry of its own, so back leads to the settings", () => {
    const { history, navigator } = openLinks();
    expect(history.entries).toEqual([START_ROUTE, SETTINGS_ROUTE, LINKS_ROUTE]);

    history.deliverPop(-1);
    history.deliverAllPops();

    expect(navigator.route).toEqual(SETTINGS_ROUTE);
    expect(history.index).toBe(1);
  });

  it("closes with the settings in one go", () => {
    const { history, navigator } = openLinks();

    navigator.backTo(START_ROUTE);
    history.deliverAllPops();

    expect(navigator.route).toEqual(START_ROUTE);
    expect(history.index).toBe(0);
  });

  it("stays closed on the browser's forward, like the settings themselves", () => {
    const { history, navigator } = openLinks();
    history.deliverPop(-1);

    history.deliverPop(1);
    history.deliverAllPops();
    expect(navigator.route).toEqual(SETTINGS_ROUTE);
    expect(history.index).toBe(1);

    history.deliverPop(-1);
    history.deliverPop(1);
    history.deliverAllPops();
    expect(navigator.route).toEqual(START_ROUTE);
    expect(history.index).toBe(0);
  });

  it("leaves both closed after a reload", () => {
    const history = new FakeHistory([START_ROUTE, SETTINGS_ROUTE, LINKS_ROUTE]);

    const navigator = new Navigator(history);
    history.deliverAllPops();

    expect(navigator.route).toEqual(START_ROUTE);
    expect(history.index).toBe(0);
  });
});
