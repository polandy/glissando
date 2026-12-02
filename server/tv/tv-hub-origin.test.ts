import { describe, expect, it } from "vitest";
import { MAX_WRONG_CLAIMS } from "./claim-lockout";
import { MAX_SESSIONS, MAX_SESSIONS_PER_ORIGIN } from "./tv-hub";
import { hubHarness, made } from "./testing/tv-hub-harness";

describe("sessions per origin", () => {
  it("lets one origin hold MAX_SESSIONS_PER_ORIGIN, then replaces its own oldest", () => {
    const { hub, advanceClock } = hubHarness();
    const mine = Array.from({ length: MAX_SESSIONS_PER_ORIGIN }, () => {
      advanceClock(1);
      return made(hub.create("a"));
    });
    const other = made(hub.create("b"));
    advanceClock(1);
    made(hub.create("a"));
    expect(hub.sourceOf(mine[0]?.tvKey ?? "")).toBeUndefined();
    expect(hub.sourceOf(mine[1]?.tvKey ?? "")).toBeDefined();
    expect(hub.sourceOf(other.tvKey)).toBeDefined();
  });

  it("counts a share link's session against its origin too", () => {
    const { hub, advanceClock } = hubHarness();
    const first = made(hub.createBound("token", "a"));
    for (let i = 0; i < MAX_SESSIONS_PER_ORIGIN; i++) {
      advanceClock(1);
      made(hub.create("a"));
    }
    expect(hub.sourceOf(first.tvKey)).toBeUndefined();
  });

  it("never evicts another origin's session when the hub is full", () => {
    const { hub, advanceClock } = hubHarness();
    const victims = Array.from({ length: MAX_SESSIONS }, (_, index) => {
      advanceClock(1);
      return made(hub.create(`origin-${index}`));
    });
    expect(hub.create("newcomer")).toBeUndefined();
    expect(victims.every(({ tvKey }) => hub.sourceOf(tvKey) !== undefined)).toBe(true);
  });
});

describe("wrong codes", () => {
  it("locks the origin after MAX_WRONG_CLAIMS, even against the right code", () => {
    const { hub } = hubHarness();
    const { code } = made(hub.create("tv"));
    for (let i = 0; i < MAX_WRONG_CLAIMS; i++) expect(hub.claim("ZZZZ", "guesser")).toBeUndefined();
    expect(hub.claimLocked("guesser")).toBe(true);
    expect(hub.claim(code, "guesser")).toBeUndefined();
    expect(hub.claimLocked("tv")).toBe(false);
    expect(hub.claim(code, "phone")).toBeDefined();
  });
});
