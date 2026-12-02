/** A code is four letters, so an origin that keeps guessing is shut out for a while. */
export const MAX_WRONG_CLAIMS = 5;
export const CLAIM_LOCKOUT_MS = 15 * 60 * 1000;

interface Attempts {
  readonly windowStart: number;
  wrong: number;
}

/** Wrong codes per origin in memory only; expiry is checked on each call. */
export function createClaimLockout(now: () => number) {
  const attempts = new Map<string, Attempts>();

  const prune = (): void => {
    for (const [origin, entry] of attempts) {
      if (now() - entry.windowStart >= CLAIM_LOCKOUT_MS) attempts.delete(origin);
    }
  };

  return {
    isLocked(origin: string): boolean {
      prune();
      return (attempts.get(origin)?.wrong ?? 0) >= MAX_WRONG_CLAIMS;
    },

    recordWrongClaim(origin: string): void {
      prune();
      const entry = attempts.get(origin);
      if (entry === undefined) attempts.set(origin, { windowStart: now(), wrong: 1 });
      else entry.wrong += 1;
    },

    trackedOrigins: (): number => attempts.size,
  };
}
