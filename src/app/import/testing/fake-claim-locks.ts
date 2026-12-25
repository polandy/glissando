import type { ClaimLocks, ReleaseLock } from "../claim-locks";

/** The locks of one browser, shared by its tabs; `held` names the claims whose import runs. */
export class FakeClaimLocks implements ClaimLocks {
  readonly held = new Set<string>();

  hold(claimId: string): Promise<ReleaseLock> {
    this.held.add(claimId);
    return Promise.resolve(() => Promise.resolve(void this.held.delete(claimId)));
  }

  async ifFree(claimId: string, action: () => Promise<void>): Promise<void> {
    if (!this.held.has(claimId)) await action();
  }
}

/** Locks the browser refuses to every import. */
export class RefusingClaimLocks extends FakeClaimLocks {
  readonly refusal = new Error("the lock is refused");

  override hold(): Promise<ReleaseLock> {
    return Promise.reject(this.refusal);
  }
}
