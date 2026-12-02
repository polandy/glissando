import { describe, expect, it } from "vitest";
import { CLAIM_LOCKOUT_MS, createClaimLockout, MAX_WRONG_CLAIMS } from "./claim-lockout";

function lockoutOnTestClock() {
  let now = 0;
  const lockout = createClaimLockout(() => now);
  const wrongClaims = (origin: string, count: number) => {
    for (let i = 0; i < count; i++) lockout.recordWrongClaim(origin);
  };
  return {
    lockout,
    wrongClaims,
    advance(ms: number) {
      now += ms;
    },
  };
}

describe("claim lockout", () => {
  it("locks an origin after MAX_WRONG_CLAIMS wrong codes, and no one else", () => {
    const { lockout, wrongClaims } = lockoutOnTestClock();
    wrongClaims("a", MAX_WRONG_CLAIMS - 1);
    expect(lockout.isLocked("a")).toBe(false);
    wrongClaims("a", 1);
    expect([lockout.isLocked("a"), lockout.isLocked("b")]).toEqual([true, false]);
  });

  it("unlocks CLAIM_LOCKOUT_MS after the first wrong code of its window", () => {
    const { lockout, wrongClaims, advance } = lockoutOnTestClock();
    wrongClaims("a", MAX_WRONG_CLAIMS);
    advance(CLAIM_LOCKOUT_MS - 1);
    expect(lockout.isLocked("a")).toBe(true);
    advance(1);
    expect(lockout.isLocked("a")).toBe(false);
  });

  it("forgets wrong codes older than CLAIM_LOCKOUT_MS, so a slow typist is never locked", () => {
    const { lockout, wrongClaims, advance } = lockoutOnTestClock();
    wrongClaims("a", MAX_WRONG_CLAIMS - 1);
    advance(CLAIM_LOCKOUT_MS);
    wrongClaims("a", 1);
    expect(lockout.isLocked("a")).toBe(false);
  });

  it("keeps no entry for an origin once its window has passed", () => {
    const { lockout, wrongClaims, advance } = lockoutOnTestClock();
    wrongClaims("a", 1);
    wrongClaims("b", 1);
    advance(CLAIM_LOCKOUT_MS);
    wrongClaims("c", 1);
    expect(lockout.trackedOrigins()).toBe(1);
  });
});
