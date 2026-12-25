/** Resolves once every tab finds the lock free. */
export type ReleaseLock = () => Promise<void>;

/** Tells every tab which claims belong to a running import; a closed tab's locks go with it. */
export interface ClaimLocks {
  /** Resolves once the claim is held, with the function that lets go of it. */
  hold(claimId: string): Promise<ReleaseLock>;
  /** Runs `action` while holding the claim itself; does nothing while a running import holds it. */
  ifFree(claimId: string, action: () => Promise<void>): Promise<void>;
}

const CLAIM_LOCK_PREFIX = "glissando-import:";

const lockName = (claimId: string): string => `${CLAIM_LOCK_PREFIX}${claimId}`;

/** Null where the browser has no Web Locks, such as on a page without a secure context. */
export function browserClaimLocks(browser: {
  readonly locks?: LockManager | undefined;
}): ClaimLocks | null {
  const { locks } = browser;
  if (locks === undefined) return null;
  return {
    hold: (claimId) =>
      new Promise((held, refused) => {
        const { promise: letGo, resolve } = Promise.withResolvers<undefined>();
        const ended = locks.request(lockName(claimId), () => {
          held(async () => {
            resolve(undefined);
            await ended;
          });
          return letGo;
        });
        ended.catch(refused);
      }),
    ifFree: async (claimId, action) => {
      await locks.request(lockName(claimId), { ifAvailable: true }, async (lock) => {
        if (lock !== null) await action();
      });
    },
  };
}
