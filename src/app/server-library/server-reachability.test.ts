import { describe, expect, it } from "vitest";
import {
  ServerLibraryIncompatibleError,
  ServerLibraryUnavailableError,
} from "../../server-library/server-library-client";
import { FakeScheduler } from "../../ui-kit/testing/fake-scheduler";
import { RECHECK_MS, ServerReachability } from "./server-reachability";

const unanswered = () => new ServerLibraryUnavailableError("GET /api/library");

function harness({ online = true } = {}) {
  const scheduler = new FakeScheduler();
  let networkListener: ((online: boolean) => void) | null = null;
  const server = { failure: null as Error | null, probes: 0, online };
  const logged: unknown[] = [];
  const reachability = new ServerReachability({
    network: {
      isOnline: () => server.online,
      onChange: (listener) => {
        networkListener = listener;
        return () => (networkListener = null);
      },
    },
    probe: () => {
      server.probes += 1;
      return server.failure === null ? Promise.resolve() : Promise.reject(server.failure);
    },
    scheduler,
    log: (error) => logged.push(error),
  });
  const told: boolean[] = [];
  const goOnline = (next: boolean) => {
    server.online = next;
    networkListener?.(next);
  };
  const watch = () => reachability.subscribe((reachable) => told.push(reachable));
  return { reachability, scheduler, server, told, logged, goOnline, watch };
}

describe("whether the Glissando server can be reached", () => {
  it("asks the server as soon as someone listens, and says when it does not answer", async () => {
    const { reachability, server, told, watch } = harness();
    server.failure = unanswered();

    watch();
    await reachability.settled();

    expect(told).toEqual([true, false]);
  });

  it("asks again after a while, and says when the server answers again", async () => {
    const { reachability, scheduler, server, told, watch } = harness();
    server.failure = unanswered();
    watch();
    await reachability.settled();

    server.failure = null;
    scheduler.advance(RECHECK_MS);
    await reachability.settled();

    expect(server.probes).toBe(2);
    expect(told).toEqual([true, false, true]);
  });

  it("says at once when the device goes offline, and asks when it is back", async () => {
    const { reachability, server, told, watch, goOnline } = harness();
    watch();
    await reachability.settled();

    goOnline(false);
    expect(told.at(-1)).toBe(false);
    goOnline(true);
    await reachability.settled();

    expect(told).toEqual([true, false, true]);
    expect(server.probes).toBe(2);
  });

  it("starts out of reach on a device that is offline", () => {
    const { told, server, watch } = harness({ online: false });

    watch();

    expect(told).toEqual([false]);
    expect(server.probes).toBe(0);
  });

  it("ignores an answer that arrives after the device went offline", async () => {
    const { reachability, told, watch, goOnline } = harness();
    watch();

    goOnline(false);
    await reachability.settled();

    expect(told).toEqual([true, false]);
  });

  it("counts a server that does not fit this app as reached", async () => {
    const { reachability, server, told, watch } = harness();
    server.failure = new ServerLibraryIncompatibleError("clientTooOld");

    watch();
    await reachability.settled();

    expect(told).toEqual([true]);
  });

  it("stops asking once nobody listens", async () => {
    const { reachability, scheduler, server, watch } = harness();
    const stop = watch();
    await reachability.settled();

    stop();
    scheduler.advance(RECHECK_MS);

    expect(server.probes).toBe(1);
    expect(scheduler.pending).toBe(0);
  });
});
