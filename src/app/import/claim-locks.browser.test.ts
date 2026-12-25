import { describe, expect, it } from "vitest";
import { browserClaimLocks, type ClaimLocks } from "./claim-locks";

function webLocks(): ClaimLocks {
  const locks = browserClaimLocks(navigator);
  if (locks === null) throw new Error("the test page has no Web Locks");
  return locks;
}

describe("browserClaimLocks", () => {
  it("runs the action only once the running import has let go of its claim", async () => {
    const claimId = crypto.randomUUID();
    const ran: string[] = [];
    const release = await webLocks().hold(claimId);

    await webLocks().ifFree(claimId, () => Promise.resolve(void ran.push("while held")));
    await webLocks().ifFree(crypto.randomUUID(), () => Promise.resolve(void ran.push("other")));
    expect(ran).toEqual(["other"]);

    await release();
    await webLocks().ifFree(claimId, () => Promise.resolve(void ran.push("after release")));
    expect(ran).toEqual(["other", "after release"]);
  });

  it("is null where the browser has no Web Locks", () => {
    expect(browserClaimLocks({})).toBeNull();
  });
});
